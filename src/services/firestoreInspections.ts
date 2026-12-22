import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ActionDisposition,
  AttentionRegion,
  ClassProbability,
  FreshnessLabel,
  InspectionRecord,
} from '../types/inspection';

const USERS_COLLECTION = 'users';
const INSPECTIONS_COLLECTION = 'inspections';
const STATIC_ASSET_REGEX = /^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/;
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_FRESHNESS = new Set<FreshnessLabel>(['Fresh', 'Rotten', 'Uncertain']);
const VALID_DISPOSITIONS = new Set<ActionDisposition>([
  'Approve for Sale',
  'Inspect Manually',
  'Quarantine / Reject',
]);

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function sanitizeStaticRefUrl(url?: string): string {
  if (!url) return '';
  return STATIC_ASSET_REGEX.test(url) && url.length <= 300 ? url : '';
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned.length >= 3 && VALID_ID_REGEX.test(cleaned)
    ? cleaned
    : `FV-${Date.now().toString(36).toUpperCase()}`;
}

export async function syncUserProfile(user: User): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const path = `${USERS_COLLECTION}/${user.uid}`;
  const userRef = doc(db, USERS_COLLECTION, user.uid);
  const displayName = (user.displayName || user.email.split('@')[0] || 'Inspector').slice(0, 120);
  const photoURL =
    user.photoURL && user.photoURL.startsWith('https://') && user.photoURL.length <= 512
      ? user.photoURL
      : '';

  try {
    const existingSnap = await getDoc(userRef);
    if (!existingSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email: user.email.slice(0, 254),
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listUserInspections(uid: string): Promise<InspectionRecord[]> {
  if (!uid) return [];
  const path = INSPECTIONS_COLLECTION;
  try {
    const q = query(
      collection(db, INSPECTIONS_COLLECTION),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const records: InspectionRecord[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const createdRaw = data.createdAt;
      const iso =
        createdRaw instanceof Timestamp
          ? createdRaw.toDate().toISOString()
          : new Date().toISOString();
      const imageRefUrl =
        typeof data.imageRefUrl === 'string' && STATIC_ASSET_REGEX.test(data.imageRefUrl)
          ? data.imageRefUrl
          : '';
      records.push({
        id: typeof data.id === 'string' ? data.id : docSnap.id,
        sampleName: typeof data.sampleName === 'string' ? data.sampleName : 'Inspection Sample',
        timestamp: iso,
        imageUrl: imageRefUrl,
        sourceImageRefUrl: imageRefUrl,
        thumbnailDataUrl: imageRefUrl,
        notes: typeof data.notes === 'string' ? data.notes : '',
        isValidProduce: true,
        rejectionReason: '',
        produceType: typeof data.produceType === 'string' ? data.produceType : 'Unknown',
        freshness: VALID_FRESHNESS.has(data.freshness as FreshnessLabel)
          ? (data.freshness as FreshnessLabel)
          : 'Uncertain',
        predictedClass:
          typeof data.predictedClass === 'string' ? data.predictedClass : 'Uncertain Produce',
        confidence: clamp(Number(data.confidence), 0, 1),
        surfaceQualityScore: Math.round(clamp(Number(data.surfaceQualityScore), 0, 100)),
        actionDisposition: VALID_DISPOSITIONS.has(data.actionDisposition as ActionDisposition)
          ? (data.actionDisposition as ActionDisposition)
          : 'Inspect Manually',
        shelfLifeEstimate:
          typeof data.shelfLifeEstimate === 'string' ? data.shelfLifeEstimate : '',
        storageRecommendation:
          typeof data.storageRecommendation === 'string' ? data.storageRecommendation : '',
        visualIndicators: Array.isArray(data.visualIndicators)
          ? data.visualIndicators.filter((v): v is string => typeof v === 'string').slice(0, 6)
          : [],
        topClasses: Array.isArray(data.topClasses)
          ? (data.topClasses as ClassProbability[]).slice(0, 5)
          : [],
        attentionRegions: Array.isArray(data.attentionRegions)
          ? (data.attentionRegions as AttentionRegion[]).slice(0, 6)
          : [],
        inferenceMs: Number.isFinite(Number(data.inferenceMs)) ? Number(data.inferenceMs) : 0,
        mimeType: typeof data.mimeType === 'string' ? data.mimeType : 'image/jpeg',
        decodedBytes:
          Number.isFinite(Number(data.decodedBytes)) && Number(data.decodedBytes) > 0
            ? Number(data.decodedBytes)
            : 1,
        modelUsed: typeof data.modelUsed === 'string' ? data.modelUsed : 'gemini-helium',
        syncedToCloud: true,
      });
    });

    records.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveInspectionToFirestore(
  uid: string,
  record: InspectionRecord
): Promise<void> {
  const safeId = sanitizeId(record.id);
  const path = `${INSPECTIONS_COLLECTION}/${safeId}`;
  const docRef = doc(db, INSPECTIONS_COLLECTION, safeId);

  const mimeType = VALID_MIME_TYPES.has(record.mimeType) ? record.mimeType : 'image/jpeg';
  const freshness: FreshnessLabel = VALID_FRESHNESS.has(record.freshness)
    ? record.freshness
    : 'Uncertain';
  const actionDisposition: ActionDisposition = VALID_DISPOSITIONS.has(record.actionDisposition)
    ? record.actionDisposition
    : 'Inspect Manually';

  const payload = {
    id: safeId,
    ownerId: uid,
    sampleName: (record.sampleName || 'Uploaded Sample').slice(0, 120),
    produceType: (record.produceType || 'Unknown').slice(0, 60),
    freshness,
    predictedClass: (record.predictedClass || `${freshness} Produce`).slice(0, 80),
    confidence: clamp(record.confidence, 0, 1),
    surfaceQualityScore: Math.round(clamp(record.surfaceQualityScore, 0, 100)),
    actionDisposition,
    shelfLifeEstimate: (record.shelfLifeEstimate || '').slice(0, 120),
    storageRecommendation: (record.storageRecommendation || '').slice(0, 300),
    visualIndicators: record.visualIndicators.slice(0, 6).map((s) => String(s).slice(0, 180)),
    topClasses: record.topClasses.slice(0, 5).map((c) => ({
      label: String(c.label).slice(0, 60),
      probability: clamp(c.probability, 0, 1),
    })),
    attentionRegions: record.attentionRegions.slice(0, 6).map((r) => ({
      x: clamp(r.x, 0, 1),
      y: clamp(r.y, 0, 1),
      radius: clamp(r.radius, 0.05, 0.35),
      intensity: clamp(r.intensity, 0, 1),
      label: String(r.label).slice(0, 64),
    })),
    inferenceMs: clamp(Math.round(record.inferenceMs), 0, 300000),
    mimeType,
    decodedBytes: clamp(Math.round(record.decodedBytes || 1), 1, 8388608),
    modelUsed: (record.modelUsed || 'gemini-helium').slice(0, 64),
    imageRefUrl: sanitizeStaticRefUrl(record.sourceImageRefUrl),
    notes: (record.notes || '').slice(0, 1000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInspectionNotesInFirestore(
  id: string,
  notes: string
): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `${INSPECTIONS_COLLECTION}/${safeId}`;
  try {
    await updateDoc(doc(db, INSPECTIONS_COLLECTION, safeId), {
      notes: notes.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInspectionFromFirestore(id: string): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `${INSPECTIONS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, INSPECTIONS_COLLECTION, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearInspectionsFromFirestore(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const path = INSPECTIONS_COLLECTION;
  try {
    const batch = writeBatch(db);
    ids.slice(0, 50).forEach((id) => {
      batch.delete(doc(db, INSPECTIONS_COLLECTION, sanitizeId(id)));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
