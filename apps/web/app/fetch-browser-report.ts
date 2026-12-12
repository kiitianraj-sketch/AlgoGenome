import type { PublicCall } from "@prereq/engine";

export async function fetchBrowserReport(
  handle: string,
  progress: (message: string) => void,
) {
  const { publicHandleReport } = await import("@prereq/engine");
  let nextRequest = 0;
  const call: PublicCall = async (method, params, schema) => {
    const url = new URL("https://codeforces.com/api/" + method);
    url.search = new URLSearchParams(params).toString();
    for (let attempt = 0; ; attempt++) {
      progress(
        method === "user.info"
          ? "Connecting to Codeforces from your browser..."
          : method === "user.rating"
            ? "Reading completed rated contests..."
            : method === "contest.list"
              ? "Checking which contests have finished..."
              : "Reading submissions starting at " + params.from + "...",
      );
      await new Promise((resolve) =>
        setTimeout(resolve, Math.max(0, nextRequest - Date.now())),
      );
      nextRequest = Date.now() + 2100;
      let response: Response;
      try {
        response = await fetch(url, {
          credentials: "omit",
          signal: AbortSignal.timeout(20000),
          redirect: "error",
        });
      } catch {
        throw Error(
          "Neither the server nor this browser could reach the Codeforces API. Open the profile link below to check access, then retry.",
        );
      }
      const envelope = await response.json().catch(() => null);
      if (
        response.status === 429 ||
        /limit exceeded/i.test(envelope?.comment ?? "")
      ) {
        if (attempt < 2) continue;
        throw Error(
          "Codeforces is rate limiting requests. Wait a moment and retry.",
        );
      }
      if (response.ok && envelope?.status === "OK")
        return schema.parse(envelope.result);
      if (envelope?.status === "FAILED" && typeof envelope.comment === "string")
        throw Error(envelope.comment);
      throw Error(
        "Codeforces could not serve the public API request. Check access using the profile link below.",
      );
    }
  };
  return publicHandleReport(handle, call);
}
