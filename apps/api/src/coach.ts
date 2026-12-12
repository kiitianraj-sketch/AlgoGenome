import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Post,
  ServiceUnavailableException,
} from "@nestjs/common";
import { coachRequest, coachResponse } from "@prereq/shared";

/** Responsible-use rules sent with every request; the model never sees code or problem statements. */
export const coachRules = [
  "You are a study coach inside a competitive programming training platform.",
  "You receive aggregated practice statistics as JSON: concept ids, counts and mastery estimates between 0 and 1.",
  "Reply in plain text, at most 180 words, as three short sections: Focus next, Why, This week.",
  "Explain which concept to study next and why, pointing to prerequisite evidence in the data, and suggest a rating range relative to the learner's rating.",
  "Never write solution code, pseudo-code or a full solution approach for any specific problem.",
  "Never help with a contest that is in progress; if asked, decline.",
  "Do not invent numbers that are not in the input. If the data is thin, say so and suggest a concept check.",
].join("\n");

@Controller("coach")
export class CoachController {
  @Post()
  async advise(@Body() input: unknown) {
    const parsed = coachRequest.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException("Send the aggregated practice summary.");
    if (parsed.data.locked)
      throw new ConflictException(
        "A contest is in progress. The coach resumes after it finishes.",
      );
    const key = process.env.GEMINI_API_KEY;
    if (!key)
      throw new ServiceUnavailableException(
        "The AI coach is not configured on this server.",
      );
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    let body: unknown;
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: coachRules }] },
            contents: [
              { role: "user", parts: [{ text: JSON.stringify(parsed.data) }] },
            ],
            generationConfig: { temperature: 0.4, maxOutputTokens: 600 },
          }),
          signal: AbortSignal.timeout(20000),
        },
      );
      body = await response.json();
      if (!response.ok) throw Error(String(response.status));
    } catch {
      // The provider's message can echo request details, so it is not passed through.
      throw new BadGatewayException(
        "The AI provider did not answer. Try again shortly.",
      );
    }
    const parts = (
      body as { candidates?: { content?: { parts?: { text?: unknown }[] } }[] }
    ).candidates?.[0]?.content?.parts;
    const advice = (parts ?? [])
      .map((p) => (typeof p.text === "string" ? p.text : ""))
      .join("")
      .trim()
      .slice(0, 4000);
    if (!advice)
      throw new BadGatewayException("The AI provider returned no advice.");
    return coachResponse.parse({ advice, model });
  }
}
