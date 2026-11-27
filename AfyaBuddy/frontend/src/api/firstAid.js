import { hybridModel, cloudModel, fileToPart, onDeviceStatus } from "./ai";
import { checkRedFlags } from "./redFlags";
import { matchProtocol } from "../data/protocols";

function parseJson(text) {
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

export async function getFirstAid(query, language = "English") {
  const redFlags = checkRedFlags(query);   // instant, no AI
  const protocol = matchProtocol(query);
  const status = await onDeviceStatus();
  const source = status === "available" ? "on-device" : "cloud";

  // No matching protocol: don't let the model improvise treatment.
  if (!protocol) {
    return { redFlags, protocolId: null, source: "none", unmatched: true };
  }

  const prompt = `You are a first aid assistant. Use ONLY the protocol below.
Do not add steps, medicines or advice that are not in it. Do not diagnose.
Rewrite it in simple, calm ${language}.
Return ONLY JSON with keys: title, steps (array), do_not (array), seek_help_if (array).

PROTOCOL:
${JSON.stringify({ title: protocol.title, steps: protocol.steps,
  do_not: protocol.do_not, seek_help_if: protocol.seek_help_if })}

USER SITUATION: ${query}`;

  try {
    const result = await hybridModel.generateContent(prompt);
    const data = parseJson(result.response.text());
    return { ...data, redFlags, protocolId: protocol.id, source };
  } catch (err) {
    // Safety net: if the model fails or returns bad JSON, show the vetted protocol as-is.
    console.warn("Model failed, using raw protocol", err);
    return {
      title: protocol.title, steps: protocol.steps, do_not: protocol.do_not,
      seek_help_if: protocol.seek_help_if, redFlags,
      protocolId: protocol.id, source: "protocol-only",
    };
  }
}

// Cloud-only: describe what's visible, never diagnose.
export async function analyzeImage(file) {
  const part = await fileToPart(file);
  const result = await cloudModel.generateContent([
    `Describe what you can see in this injury photo in plain words
(e.g. size, colour, bleeding, swelling). Do NOT diagnose. State clearly that
this is not a medical assessment, and say when professional care is needed.`,
    part,
  ]);
  return result.response.text();
}