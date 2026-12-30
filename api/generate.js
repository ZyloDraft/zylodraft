export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { prompt, fileUri, fileName, fileMimeType, getUploadKey } = req.body;
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({ error: "Server API key is not configured yet." });
  }

  const host = ["generativelanguage", "googleapis", "com"].join(".");
  const baseUrl = "https://" + host;

  if (getUploadKey) {
    return res.status(200).json({
      uploadEndpoint: baseUrl + "/upload/v1beta/files",
      apiKey: apiKey,
    });
  }

  try {
    if (fileName) {
      let state = "PROCESSING";
      let attempts = 0;
      while (state === "PROCESSING" && attempts < 20) {
        const statusRes = await fetch(baseUrl + "/v1beta/" + fileName, {
          headers: { "x-goog-api-key": apiKey },
        });
        const statusData = await statusRes.json();
        state = statusData.state || "ACTIVE";
        if (state === "FAILED") {
          return res.status(400).json({ error: "Video processing failed on Google AI server." });
        }
        if (state === "PROCESSING") {
          await new Promise((r) => setTimeout(r, 2000));
          attempts++;
        }
      }
    }

    const parts = [{ text: prompt }];

    if (fileUri && fileMimeType) {
      parts.push({
        fileData: {
          mimeType: fileMimeType,
          fileUri: fileUri,
        },
      });
    }

    const models = [
      ["gemini", "3.5", "flash", "lite"].join("-"),
      ["gemini", "2.5", "flash", "lite"].join("-")
    ];

    let lastError = "";
    for (const modelName of models) {
      const endpoint = baseUrl + "/v1beta/models/" + modelName + ":generateContent";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts }],
        }),
      });

      const data = await response.json();
      if (!data.error && data.candidates && data.candidates[0]) {
        const resultText = data.candidates[0].content.parts[0].text;
        return res.status(200).json({ result: resultText });
      }
      lastError = data.error ? data.error.message : "Model busy";
    }

    return res.status(400).json({ error: "Google Error: " + lastError });
  } catch (error) {
    return res.status(500).json({ error: "Catch Error: " + error.message });
  }
}
