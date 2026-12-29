let deferredPrompt;
let uploadedFileUri = null;
let uploadedFileMime = null;

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const installBtn = document.getElementById("installBtn");
  installBtn.classList.remove("hidden");
  installBtn.addEventListener("click", () => {
    deferredPrompt.prompt();
    installBtn.classList.add("hidden");
  });
});

window.onload = () => {
  if (localStorage.getItem("zylodraft_credits") === null) {
    localStorage.setItem("zylodraft_credits", "3");
  }
  updateCreditUI();
};

function updateCreditUI() {
  const isPro = localStorage.getItem("zylodraft_pro") === "true";
  const badge = document.getElementById("creditBadge");
  const upgradeBtn = document.getElementById("upgradeNavBtn");
  if (isPro) {
    badge.textContent = "⭐ PRO UNLIMITED";
    badge.style.color = "#10b981";
    badge.style.borderColor = "rgba(16, 185, 129, 0.4)";
    upgradeBtn.classList.add("hidden");
  } else {
    const credits = parseInt(localStorage.getItem("zylodraft_credits") || "0");
    badge.textContent = `Credits: ${credits} Left`;
  }
}

function checkCredits() {
  if (localStorage.getItem("zylodraft_pro") === "true") return true;
  const credits = parseInt(localStorage.getItem("zylodraft_credits") || "0");
  if (credits <= 0) {
    openModal();
    return false;
  }
  localStorage.setItem("zylodraft_credits", (credits - 1).toString());
  updateCreditUI();
  return true;
}

function openModal() {
  document.getElementById("proModal").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("proModal").classList.add("hidden");
}

function unlockPro() {
  const code = document.getElementById("proCodeInput").value.trim().toUpperCase();
  if (code === "ZYLO2026") {
    localStorage.setItem("zylodraft_pro", "true");
    updateCreditUI();
    closeModal();
    alert("🎉 zylodraft PRO Unlimited unlocked!");
  } else if (code === "TOPUP25") {
    const current = parseInt(localStorage.getItem("zylodraft_credits") || "0");
    localStorage.setItem("zylodraft_credits", (current + 25).toString());
    updateCreditUI();
    closeModal();
    alert("⚡ +25 Credits recharged successfully!");
  } else {
    alert("Invalid Recharge/License Code!");
  }
}

function switchTab(tab, btn) {
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById("creator-section").classList.toggle("hidden", tab !== "creator");
  document.getElementById("resume-section").classList.toggle("hidden", tab !== "resume");
}

async function handleVideoSelect(event) {
  const file = event.target.files[0];
  const status = document.getElementById("videoStatus");
  if (!file) {
    uploadedFileUri = null;
    uploadedFileMime = null;
    status.textContent = "";
    return;
  }

  if (file.size > 500 * 1024 * 1024) {
    alert("Please upload a video under 500MB!");
    event.target.value = "";
    return;
  }

  status.textContent = `⏳ Uploading ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`;

  try {
    const keyRes = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ getUploadKey: true })
    });
    const { uploadEndpoint } = await keyRes.json();

    const uploadRes = await fetch(uploadEndpoint, {
      method: "POST",
      headers: {
        "X-Goog-Upload-Protocol": "raw",
        "X-Goog-Upload-Command": "upload, finalize",
        "Content-Type": file.type || "video/mp4"
      },
      body: file
    });

    const uploadData = await uploadRes.json();
    if (uploadData.file && uploadData.file.uri) {
      uploadedFileUri = uploadData.file.uri;
      uploadedFileMime = file.type || "video/mp4";
      status.textContent = `✅ Ready (Short/Long Video): ${file.name}`;
    } else {
      status.textContent = "❌ Upload failed. Try a smaller clip.";
    }
  } catch (err) {
    status.textContent = "❌ Video upload error: " + err.message;
  }
}

async function handlePdfUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async function () {
    const typedarray = new Uint8Array(this.result);
    pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cloudflare.com";
    const pdf = await pdfjsLib.getDocument(typedarray).promise;
    let extractedText = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      extractedText += content.items.map(item => item.str).join(" ") + "\n";
    }
    document.getElementById("resumeText").value = extractedText.trim();
    alert("✅ PDF Resume text extracted successfully!");
  };
  reader.readAsArrayBuffer(file);
}

function startVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return alert("Voice input works best in Chrome/Edge browser!");

  const langSelect = document.getElementById("languageSelect");
  const voiceCode = langSelect.options[langSelect.selectedIndex].getAttribute("data-voice") || "en-US";

  const recognition = new SpeechRecognition();
  const micBtn = document.getElementById("micBtn");
  recognition.lang = voiceCode;
  recognition.start();
  micBtn.textContent = "🔴 Listening...";
  micBtn.classList.add("listening");

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    const box = document.getElementById("creatorInput");
    box.value += (box.value ? " " : "") + transcript;
  };

  recognition.onend = () => {
    micBtn.textContent = "🎙️ Speak Topic";
    micBtn.classList.remove("listening");
  };
}

async function callBackendAI(promptText, includeVideo = false) {
  if (!checkCredits()) return;

  const outputBox = document.getElementById("outputBox");
  const loading = document.getElementById("loading");
  const resultText = document.getElementById("resultText");

  outputBox.classList.remove("hidden");
  loading.classList.remove("hidden");
  resultText.textContent = "";

  const payload = { prompt: promptText };
  if (includeVideo && uploadedFileUri) {
    payload.fileUri = uploadedFileUri;
    payload.fileMimeType = uploadedFileMime;
  }

  try {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    loading.classList.add("hidden");

    if (data.error) {
      resultText.textContent = "Error: " + data.error;
    } else {
      resultText.textContent = data.result;
    }
  } catch (err) {
    loading.classList.add("hidden");
    resultText.textContent = "Network Error: " + err.message;
  }
}

function generateContent() {
  const topic = document.getElementById("creatorInput").value.trim();
  const lang = document.getElementById("languageSelect").value;
  const tone = document.getElementById("toneSelect").value;

  if (!topic && !uploadedFileUri) {
    return alert("Upload a short or long video OR speak/type a topic first!");
  }

  const prompt = `Act as a viral Instagram & X (Twitter) Growth Strategist. Analyze the attached video (whether short Reel or long-form video) and/or text notes, and respond strictly in ${lang} with a ${tone} tone:

1. 📸 INSTAGRAM REELS & CLIPS PACK:
   - Best Viral Clip Timestamps (if long video) + 3 Scroll-Stopping Hook Lines
   - High-Engagement Instagram Caption with Call-To-Action (CTA)
   - 15 Trending & Niche Hashtags

2. 🐦 X (TWITTER) VIRAL POST & THREAD:
   - 1 Punchy Standalone Video Post (under 280 chars)
   - 4-Tweet Viral Thread summarizing the best moments

3. ▶️ YOUTUBE SHORTS / LONG VIDEO SEO:
   - Catchy Title + SEO Description + Chapter Highlights

Extra Notes/Topic: ${topic || "Analyze directly from the uploaded video."}`;

  callBackendAI(prompt, true);
}

function generateResume() {
  const resume = document.getElementById("resumeText").value.trim();
  const jd = document.getElementById("jobDesc").value.trim();
  const lang = document.getElementById("languageSelect").value;
  const tone = document.getElementById("toneSelect").value;
  if (!resume || !jd) return alert("Upload/Paste your Resume and Job Description!");

  const prompt = `Act as an elite Global ATS Resume Coach. Respond strictly in ${lang} with a ${tone} tone. Analyze this Resume vs Job Description:
1. ATS Match Score (0-100%) + Top 5 missing keywords.
2. 4 rewritten, metric-driven resume bullet points tailored to this job.
3. Top 5 tricky Interview Questions this company will ask + winning sample answers.

Resume: ${resume}
Job Description: ${jd}`;

  callBackendAI(prompt, false);
}

function generateColdEmail() {
  const resume = document.getElementById("resumeText").value.trim();
  const jd = document.getElementById("jobDesc").value.trim();
  const lang = document.getElementById("languageSelect").value;
  const tone = document.getElementById("toneSelect").value;
  if (!resume || !jd) return alert("Enter both Resume and Job Description!");

  const prompt = `Act as an executive career strategist. Write in ${lang} using a ${tone} tone:
1. A high-converting Cold Email to the Hiring Manager/Recruiter (with 2 catchy subject lines).
2. A short 280-character LinkedIn Connection Request DM.
3. A follow-up message after 5 days.

Candidate Resume: ${resume}
Target Job: ${jd}`;

  callBackendAI(prompt, false);
}

function copyResult() {
  navigator.clipboard.writeText(document.getElementById("resultText").textContent);
  alert("Copied to clipboard!");
}

function downloadPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const text = document.getElementById("resultText").textContent;
  const lines = doc.splitTextToSize(text, 180);
  doc.setFontSize(11);
  doc.text(lines, 15, 20);
  doc.save("zylodraft_result.pdf");
}
