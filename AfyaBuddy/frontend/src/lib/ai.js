import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from "firebase/ai";
import { app } from "./firebase";

const ai = getAI(app, { backend: new GoogleAIBackend() });

// Main model: on-device when possible, cloud otherwise.
export const hybridModel = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_ON_DEVICE,
  inCloudParams: { model: "gemini-2.5-flash-lite" },
});

// Cloud-only model, for tasks on-device can't do (e.g. images).
export const cloudModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_IN_CLOUD,
});

// Used for the on-device / cloud badge. This is an approximation:
// it reports whether Chrome's local model is ready, not which backend answered.
export async function onDeviceStatus() {
  try {
    if (!("LanguageModel" in window)) return "unavailable";
    return await window.LanguageModel.availability();
  } catch {
    return "unavailable";
  }
}

export async function fileToPart(file) {
  const base64 = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result.split(",")[1]);
    reader.readAsDataURL(file);
  });
  return { inlineData: { data: base64, mimeType: file.type } };
}