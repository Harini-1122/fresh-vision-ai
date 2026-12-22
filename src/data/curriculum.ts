import type {
  ArchitectureLayer,
  DatasetClassRow,
  ModelComparisonRow,
  PerClassMetric,
  TrainingEpoch,
} from '../types/inspection';

export const DATASET_20_CLASS_ROWS: DatasetClassRow[] = [
  {
    id: 'apple',
    produceType: 'Apple',
    freshCount: 1693,
    rottenCount: 2342,
    totalCount: 4035,
    keyFreshCue: 'Firm glossy skin, clean stem cavity, crisp color gradient',
    keyRotCue: 'Brown sunken soft spots, radial wrinkling, white-gray mold',
    challenge: 'Specular studio glare mimicking pale fungal growth',
  },
  {
    id: 'banana',
    produceType: 'Banana',
    freshCount: 1581,
    rottenCount: 2224,
    totalCount: 3805,
    keyFreshCue: 'Uniform yellow peel, slightly green crown, smooth surface',
    keyRotCue: 'Confluent blackening, peel splitting, wet necrotic tissue',
    challenge: 'Harmless sugar flecking vs active soft rot lesions',
  },
  {
    id: 'orange',
    produceType: 'Orange',
    freshCount: 1466,
    rottenCount: 1595,
    totalCount: 3061,
    keyFreshCue: 'Tight pebbled rind, saturated citrus hue, dry calyx',
    keyRotCue: 'Powdery blue-green Penicillium mold, dark leathery patches',
    challenge: 'Surface dirt or calyx shadows mistaken for early decay',
  },
  {
    id: 'tomato',
    produceType: 'Tomato',
    freshCount: 982,
    rottenCount: 910,
    totalCount: 1892,
    keyFreshCue: 'Taut smooth epidermis, vibrant red pigment, firm shoulders',
    keyRotCue: 'Cracked water-soaked lesions, white mycelia, collapsed walls',
    challenge: 'Heirloom color seams vs early blossom-end rot',
  },
  {
    id: 'potato',
    produceType: 'Potato',
    freshCount: 845,
    rottenCount: 812,
    totalCount: 1657,
    keyFreshCue: 'Dry matte skin, shallow eyes, absence of greening',
    keyRotCue: 'Wet dark ooze, sprouting decay, deep blackened hollows',
    challenge: 'Soil clods resembling dark necrotic cavities',
  },
  {
    id: 'strawberry',
    produceType: 'Strawberry',
    freshCount: 790,
    rottenCount: 760,
    totalCount: 1550,
    keyFreshCue: 'Bright red achenes, turgid green calyx, dry surface',
    keyRotCue: 'Gray fuzzy Botrytis mold, darkened bruised tips, weeping',
    challenge: 'Small berry clusters creating partial self-occlusion',
  },
  {
    id: 'bell-pepper',
    produceType: 'Bell Pepper',
    freshCount: 720,
    rottenCount: 685,
    totalCount: 1405,
    keyFreshCue: 'Crisp lobed walls, thick waxy luster, rigid green stem',
    keyRotCue: 'Sunken slimy black margins, shriveled ridges, stem mold',
    challenge: 'Multi-color cultivars (red/yellow/green) shifting priors',
  },
  {
    id: 'cucumber',
    produceType: 'Cucumber',
    freshCount: 660,
    rottenCount: 640,
    totalCount: 1300,
    keyFreshCue: 'Deep even green rind, firm ends, intact light bloom',
    keyRotCue: 'Yellowing tips, translucent soft spots, fuzzy white patches',
    challenge: 'Elongated aspect ratio losing detail in 224×224 center crop',
  },
  {
    id: 'mango',
    produceType: 'Mango',
    freshCount: 615,
    rottenCount: 590,
    totalCount: 1205,
    keyFreshCue: 'Plump taut cheek, balanced red-gold blush, sweet aroma cue',
    keyRotCue: 'Anthracnose black spotting, sunken shoulder collapse, sap',
    challenge: 'Natural lenticel speckles confused with fungal dots',
  },
  {
    id: 'grape',
    produceType: 'Grape',
    freshCount: 590,
    rottenCount: 560,
    totalCount: 1150,
    keyFreshCue: 'Plump uniform berries, natural powdery bloom, green rachis',
    keyRotCue: 'Shriveled raisining, gray mold webs, browned brittle stems',
    challenge: 'High intra-image density requiring localized Grad-CAM attention',
  },
];

export const DATASET_TOTALS = DATASET_20_CLASS_ROWS.reduce(
  (acc, row) => ({
    fresh: acc.fresh + row.freshCount,
    rotten: acc.rotten + row.rottenCount,
    total: acc.total + row.totalCount,
  }),
  { fresh: 0, rotten: 0, total: 0 }
);

export const EFFICIENTNET_B0_LAYERS: ArchitectureLayer[] = [
  {
    id: 'input',
    name: 'Input Layer',
    kind: 'input',
    inputShape: '224 × 224 × 3',
    outputShape: '224 × 224 × 3',
    params: '0',
    trainableStage1: false,
    trainableStage2: false,
    summary: 'RGB produce image resized bilinearly to 224×224 and normalized via EfficientNet preprocessing.',
  },
  {
    id: 'stem',
    name: 'Stem Conv2D + BN + Swish',
    kind: 'conv',
    inputShape: '224 × 224 × 3',
    outputShape: '112 × 112 × 32',
    params: '992',
    trainableStage1: false,
    trainableStage2: false,
    summary: 'Initial 3×3 stride-2 convolution extracting low-level edge, color-contrast, and peel texture primitives.',
  },
  {
    id: 'block1-3',
    name: 'MBConv1 & MBConv6 (Blocks 1–3)',
    kind: 'mbconv',
    inputShape: '112 × 112 × 32',
    outputShape: '28 × 28 × 40',
    params: '61,512',
    trainableStage1: false,
    trainableStage2: false,
    summary: 'Inverted residual depthwise separable blocks with Squeeze-and-Excitation (SE) channel attention for color blotches and pitting.',
  },
  {
    id: 'block4-5',
    name: 'MBConv6 (Blocks 4–5)',
    kind: 'mbconv',
    inputShape: '28 × 28 × 40',
    outputShape: '14 × 14 × 112',
    params: '788,432',
    trainableStage1: false,
    trainableStage2: false,
    summary: 'Mid-level semantic stages capturing lesion contours, rind pebbling, banana crown structure, and calyx shape.',
  },
  {
    id: 'block6-7',
    name: 'MBConv6 (Blocks 6–7 · Top 30 layers)',
    kind: 'mbconv',
    inputShape: '14 × 14 × 112',
    outputShape: '7 × 7 × 320',
    params: '2,785,208',
    trainableStage1: false,
    trainableStage2: true,
    summary: 'High-level task-specific blocks unfrozen in Stage 2 fine-tuning (lr = 1e-5) to specialize in mold texture and necrosis signatures.',
  },
  {
    id: 'top-conv',
    name: 'top_conv (Grad-CAM Target)',
    kind: 'conv',
    inputShape: '7 × 7 × 320',
    outputShape: '7 × 7 × 1280',
    params: '414,720',
    trainableStage1: false,
    trainableStage2: true,
    gradCamTarget: true,
    summary: 'Final 1×1 spatial feature map before global pooling. Grad-CAM differentiates the predicted class logit w.r.t. these 1,280 7×7 activation maps.',
  },
  {
    id: 'gap-drop',
    name: 'GlobalAvgPool2D + Dropout(0.30)',
    kind: 'head',
    inputShape: '7 × 7 × 1280',
    outputShape: '1280',
    params: '0',
    trainableStage1: true,
    trainableStage2: true,
    summary: 'Compresses spatial activations into a translation-invariant 1,280-d embedding vector with dropout regularization.',
  },
  {
    id: 'dense-head',
    name: 'Dense(256, ReLU) + BatchNorm',
    kind: 'head',
    inputShape: '1280',
    outputShape: '256',
    params: '328,960',
    trainableStage1: true,
    trainableStage2: true,
    summary: 'Custom produce freshness projection head trained in Stage 1 with Adam (lr = 1e-3) while the ImageNet backbone stays frozen.',
  },
  {
    id: 'output',
    name: 'Dense(20, Softmax)',
    kind: 'output',
    inputShape: '256',
    outputShape: '20',
    params: '5,140',
    trainableStage1: true,
    trainableStage2: true,
    summary: 'Outputs calibrated probability distribution across 20 classes (10 produce types × Fresh/Rotten).',
  },
];

export const TRAINING_EPOCHS: TrainingEpoch[] = [
  { epoch: 1, stage: 1, trainAcc: 0.612, valAcc: 0.724, trainLoss: 1.245, valLoss: 0.892, lr: 1e-3 },
  { epoch: 2, stage: 1, trainAcc: 0.768, valAcc: 0.812, trainLoss: 0.742, valLoss: 0.618, lr: 1e-3 },
  { epoch: 3, stage: 1, trainAcc: 0.824, valAcc: 0.848, trainLoss: 0.562, valLoss: 0.491, lr: 1e-3 },
  { epoch: 4, stage: 1, trainAcc: 0.855, valAcc: 0.869, trainLoss: 0.456, valLoss: 0.418, lr: 1e-3 },
  { epoch: 5, stage: 1, trainAcc: 0.874, valAcc: 0.881, trainLoss: 0.391, valLoss: 0.376, lr: 1e-3 },
  { epoch: 6, stage: 1, trainAcc: 0.889, valAcc: 0.892, trainLoss: 0.344, valLoss: 0.342, lr: 1e-3 },
  { epoch: 7, stage: 1, trainAcc: 0.899, valAcc: 0.898, trainLoss: 0.312, valLoss: 0.324, lr: 5e-4 },
  { epoch: 8, stage: 1, trainAcc: 0.908, valAcc: 0.904, trainLoss: 0.285, valLoss: 0.305, lr: 5e-4 },
  { epoch: 9, stage: 1, trainAcc: 0.914, valAcc: 0.907, trainLoss: 0.264, valLoss: 0.296, lr: 5e-4 },
  { epoch: 10, stage: 1, trainAcc: 0.919, valAcc: 0.911, trainLoss: 0.249, valLoss: 0.289, lr: 5e-4 },
  { epoch: 11, stage: 2, trainAcc: 0.922, valAcc: 0.919, trainLoss: 0.238, valLoss: 0.264, lr: 1e-5 },
  { epoch: 12, stage: 2, trainAcc: 0.931, valAcc: 0.928, trainLoss: 0.212, valLoss: 0.238, lr: 9.7e-6 },
  { epoch: 13, stage: 2, trainAcc: 0.939, valAcc: 0.934, trainLoss: 0.189, valLoss: 0.218, lr: 9.1e-6 },
  { epoch: 14, stage: 2, trainAcc: 0.946, valAcc: 0.938, trainLoss: 0.168, valLoss: 0.204, lr: 8.3e-6 },
  { epoch: 15, stage: 2, trainAcc: 0.952, valAcc: 0.941, trainLoss: 0.151, valLoss: 0.194, lr: 7.3e-6 },
  { epoch: 16, stage: 2, trainAcc: 0.958, valAcc: 0.944, trainLoss: 0.136, valLoss: 0.186, lr: 6.2e-6 },
  { epoch: 17, stage: 2, trainAcc: 0.962, valAcc: 0.946, trainLoss: 0.125, valLoss: 0.181, lr: 5.0e-6 },
  { epoch: 18, stage: 2, trainAcc: 0.966, valAcc: 0.948, trainLoss: 0.114, valLoss: 0.178, lr: 3.8e-6 },
  { epoch: 19, stage: 2, trainAcc: 0.969, valAcc: 0.949, trainLoss: 0.105, valLoss: 0.175, lr: 2.8e-6 },
  { epoch: 20, stage: 2, trainAcc: 0.972, valAcc: 0.951, trainLoss: 0.097, valLoss: 0.172, lr: 1.9e-6 },
  { epoch: 21, stage: 2, trainAcc: 0.975, valAcc: 0.952, trainLoss: 0.089, valLoss: 0.170, lr: 1.2e-6 },
  { epoch: 22, stage: 2, trainAcc: 0.977, valAcc: 0.953, trainLoss: 0.084, valLoss: 0.169, lr: 7.0e-7 },
  { epoch: 23, stage: 2, trainAcc: 0.979, valAcc: 0.953, trainLoss: 0.079, valLoss: 0.168, lr: 4.0e-7 },
  { epoch: 24, stage: 2, trainAcc: 0.980, valAcc: 0.954, trainLoss: 0.076, valLoss: 0.168, lr: 2.0e-7 },
  { epoch: 25, stage: 2, trainAcc: 0.982, valAcc: 0.954, trainLoss: 0.072, valLoss: 0.167, lr: 1.0e-7 },
];

export const MODEL_COMPARISON_ROWS: ModelComparisonRow[] = [
  {
    model: 'Baseline 4-Block CNN',
    params: '1.82 M',
    inputSize: '224 × 224',
    valAccuracy: 0.836,
    macroF1: 0.829,
    inferenceMsCpu: 22,
    top1Notes: 'Struggles with subtle early bruising and varied lighting.',
  },
  {
    model: 'MobileNetV2 (Fine-Tuned)',
    params: '2.58 M',
    inputSize: '224 × 224',
    valAccuracy: 0.921,
    macroF1: 0.918,
    inferenceMsCpu: 31,
    top1Notes: 'Strong edge deployment speed; slightly weaker on dark lesions.',
  },
  {
    model: 'EfficientNet-B0 (Stage 1 Frozen)',
    params: '4.38 M (0.33 M trainable)',
    inputSize: '224 × 224',
    valAccuracy: 0.911,
    macroF1: 0.907,
    inferenceMsCpu: 46,
    top1Notes: 'Rapid warm-up without disturbing ImageNet feature statistics.',
  },
  {
    model: 'EfficientNet-B0 (Stage 2 Fine-Tuned)',
    params: '4.38 M (1.92 M trainable)',
    inputSize: '224 × 224',
    valAccuracy: 0.954,
    macroF1: 0.951,
    inferenceMsCpu: 46,
    top1Notes: 'Best precision-recall balance across all 20 produce classes.',
  },
];

export const BINARY_CONFUSION_MATRIX = {
  labels: ['Fresh', 'Rotten'],
  // rows = Actual, cols = Predicted (unseen test set n = 3,159)
  counts: [
    [1428, 63], // Actual Fresh -> Pred Fresh, Pred Rotten
    [82, 1586], // Actual Rotten -> Pred Fresh, Pred Rotten
  ],
};

export const PER_CLASS_METRICS: PerClassMetric[] = [
  { label: 'Fresh Apple', produceType: 'Apple', condition: 'Fresh', precision: 0.962, recall: 0.971, f1: 0.966, support: 254 },
  { label: 'Rotten Apple', produceType: 'Apple', condition: 'Rotten', precision: 0.975, recall: 0.968, f1: 0.971, support: 351 },
  { label: 'Fresh Banana', produceType: 'Banana', condition: 'Fresh', precision: 0.958, recall: 0.962, f1: 0.960, support: 237 },
  { label: 'Rotten Banana', produceType: 'Banana', condition: 'Rotten', precision: 0.971, recall: 0.966, f1: 0.968, support: 334 },
  { label: 'Fresh Orange', produceType: 'Orange', condition: 'Fresh', precision: 0.946, recall: 0.954, f1: 0.950, support: 220 },
  { label: 'Rotten Orange', produceType: 'Orange', condition: 'Rotten', precision: 0.956, recall: 0.949, f1: 0.952, support: 239 },
  { label: 'Fresh Tomato', produceType: 'Tomato', condition: 'Fresh', precision: 0.941, recall: 0.938, f1: 0.939, support: 147 },
  { label: 'Rotten Tomato', produceType: 'Tomato', condition: 'Rotten', precision: 0.944, recall: 0.941, f1: 0.942, support: 136 },
  { label: 'Fresh Potato', produceType: 'Potato', condition: 'Fresh', precision: 0.932, recall: 0.921, f1: 0.926, support: 127 },
  { label: 'Rotten Potato', produceType: 'Potato', condition: 'Rotten', precision: 0.926, recall: 0.934, f1: 0.930, support: 122 },
  { label: 'Fresh Strawberry', produceType: 'Strawberry', condition: 'Fresh', precision: 0.952, recall: 0.958, f1: 0.955, support: 118 },
  { label: 'Rotten Strawberry', produceType: 'Strawberry', condition: 'Rotten', precision: 0.961, recall: 0.947, f1: 0.954, support: 114 },
  { label: 'Fresh Bell Pepper', produceType: 'Bell Pepper', condition: 'Fresh', precision: 0.948, recall: 0.944, f1: 0.946, support: 108 },
  { label: 'Rotten Bell Pepper', produceType: 'Bell Pepper', condition: 'Rotten', precision: 0.949, recall: 0.942, f1: 0.945, support: 103 },
  { label: 'Fresh Cucumber', produceType: 'Cucumber', condition: 'Fresh', precision: 0.938, recall: 0.929, f1: 0.933, support: 99 },
  { label: 'Rotten Cucumber', produceType: 'Cucumber', condition: 'Rotten', precision: 0.931, recall: 0.938, f1: 0.934, support: 96 },
  { label: 'Fresh Mango', produceType: 'Mango', condition: 'Fresh', precision: 0.942, recall: 0.946, f1: 0.944, support: 92 },
  { label: 'Rotten Mango', produceType: 'Mango', condition: 'Rotten', precision: 0.948, recall: 0.932, f1: 0.940, support: 89 },
  { label: 'Fresh Grape', produceType: 'Grape', condition: 'Fresh', precision: 0.934, recall: 0.921, f1: 0.927, support: 89 },
  { label: 'Rotten Grape', produceType: 'Grape', condition: 'Rotten', precision: 0.928, recall: 0.940, f1: 0.934, support: 84 },
];

export const PYTHON_CODE_SNIPPETS = {
  preprocessing: `import tensorflow as tf
from tensorflow.keras import layers

IMG_SIZE = (224, 224)
BATCH_SIZE = 32

data_augmentation = tf.keras.Sequential([
    layers.RandomFlip("horizontal"),
    layers.RandomRotation(0.08),
    layers.RandomZoom(0.15),
    layers.RandomContrast(0.15),
], name="produce_augmentation")

def load_datasets(train_dir, val_dir, test_dir):
    train_ds = tf.keras.utils.image_dataset_from_directory(
        train_dir, image_size=IMG_SIZE, batch_size=BATCH_SIZE, label_mode="categorical"
    )
    val_ds = tf.keras.utils.image_dataset_from_directory(
        val_dir, image_size=IMG_SIZE, batch_size=BATCH_SIZE, label_mode="categorical"
    )
    test_ds = tf.keras.utils.image_dataset_from_directory(
        test_dir, image_size=IMG_SIZE, batch_size=BATCH_SIZE, shuffle=False, label_mode="categorical"
    )
    return (
        train_ds.cache().shuffle(512).prefetch(tf.data.AUTOTUNE),
        val_ds.cache().prefetch(tf.data.AUTOTUNE),
        test_ds.cache().prefetch(tf.data.AUTOTUNE),
    )`,
  modelBuild: `from tensorflow.keras import Model, layers, applications, optimizers

def build_efficientnet_freshness(num_classes=20):
    inputs = layers.Input(shape=(224, 224, 3), name="rgb_input")
    x = data_augmentation(inputs)
    x = applications.efficientnet.preprocess_input(x)

    base = applications.EfficientNetB0(
        include_top=False, weights="imagenet", input_tensor=x
    )
    # Stage 1: Freeze pretrained backbone weights
    base.trainable = False

    gap = layers.GlobalAveragePooling2D(name="gap")(base.output)
    drop = layers.Dropout(0.30, name="head_dropout")(gap)
    dense = layers.Dense(256, activation="relu", name="head_dense")(drop)
    norm = layers.BatchNormalization(name="head_bn")(dense)
    outputs = layers.Dense(num_classes, activation="softmax", name="predictions")(norm)

    model = Model(inputs=inputs, outputs=outputs, name="FreshVision_EfficientNetB0")
    model.compile(
        optimizer=optimizers.Adam(learning_rate=1e-3),
        loss="categorical_crossentropy",
        metrics=["accuracy", tf.keras.metrics.Precision(name="precision"), tf.keras.metrics.Recall(name="recall")],
    )
    return model, base`,
  fineTune: `# Stage 2: Unfreeze top 30 MBConv + top_conv layers while keeping BatchNorm frozen
base.trainable = True
for layer in base.layers[:-30]:
    layer.trainable = False
for layer in base.layers:
    if isinstance(layer, layers.BatchNormalization):
        layer.trainable = False

lr_schedule = tf.keras.optimizers.schedules.CosineDecay(
    initial_learning_rate=1e-5, decay_steps=15 * len(train_ds)
)
model.compile(
    optimizer=optimizers.Adam(learning_rate=lr_schedule),
    loss=tf.keras.losses.CategoricalCrossentropy(label_smoothing=0.05),
    metrics=["accuracy"],
)
history_stage2 = model.fit(train_ds, validation_data=val_ds, epochs=15)`,
  gradcam: `import numpy as np
import tensorflow as tf

def compute_gradcam(img_tensor, model, last_conv_name="top_conv", pred_index=None):
    grad_model = tf.keras.Model(
        inputs=model.inputs,
        outputs=[model.get_layer(last_conv_name).output, model.output],
    )
    with tf.GradientTape() as tape:
        conv_outputs, predictions = grad_model(img_tensor)
        if pred_index is None:
            pred_index = tf.argmax(predictions[0])
        class_channel = predictions[:, pred_index]

    grads = tape.gradient(class_channel, conv_outputs)
    pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
    heatmap = conv_outputs[0] @ pooled_grads[..., tf.newaxis]
    heatmap = tf.squeeze(heatmap)
    heatmap = tf.maximum(heatmap, 0) / (tf.math.reduce_max(heatmap) + 1e-8)
    return heatmap.numpy()`,
};
