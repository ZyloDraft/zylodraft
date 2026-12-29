export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { prompt, fileUri, fileMimeType, getUploadKey } = req.body;
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({ error: "Server API key is not configured yet." });
  }

  if (getUploadKey) {
    return res.status(200).json({ uploadEndpoint: `https://googleapis.com{apiKey}` });
  }

  try {
    const parts = [{ text: prompt }];

    if (fileUri && fileMimeType) {
      parts.push({
        fileData: {
          mimeType: fileMimeType,
          fileUri: fileUri,
        },
      });
    }

    const response = await fetch(
      `https://googleapis.com{apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
        }),
      }
    );

    const data = await response.json();
    if (data.error) {
      return res.status(400).json({ error: data.error.message });
    }

    const resultText = data.candidates[0].content.parts[0].text;
    return res.status(200).json({ result: resultText });
  } catch (error) {
    return res.status(500).json({ error: "Failed to process video on AI server." });
  }
}
