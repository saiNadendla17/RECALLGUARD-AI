
import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_URL = "http://127.0.0.1:8000";

const ACCEPTED_FILES =
  ".pdf,.docx,.txt,.csv,.md,.py,.js,.jsx,.ts,.tsx,.html,.css,.json,.xml,.log";

function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Voice settings
  const [listening, setListening] = useState(false);
  const [voiceOutput, setVoiceOutput] = useState(true);
  const [voiceLanguage, setVoiceLanguage] = useState("en-IN");
  const [speaking, setSpeaking] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);

  const fileInputRef = useRef(null);
  const chatEndRef = useRef(null);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceOutputRef = useRef(true);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    setVoiceSupported(
      Boolean(SpeechRecognition && window.speechSynthesis)
    );

    return () => {
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    voiceOutputRef.current = voiceOutput;

    if (!voiceOutput) {
      window.speechSynthesis?.cancel();
      setSpeaking(false);
    }
  }, [voiceOutput]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  function startNewChat() {
    setMessages([]);
    setInput("");
    setFiles([]);
    setError("");
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  }

  // MICROPHONE: speech to text
  function startListening() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError(
        "Speech recognition is not supported in this browser. Please use Google Chrome."
      );
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    setError("");

    const recognition = new SpeechRecognition();

    recognition.lang = voiceLanguage;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
    };

 
recognition.onresult = (event) => {
  let transcript = "";

  for (let i = event.resultIndex; i < event.results.length; i++) {
    if (event.results[i].isFinal) {
      transcript += event.results[i][0].transcript;
    }
  }

  if (transcript.trim()) {
    setInput((previous) => {
      const prefix = previous.trim();

      return prefix
        ? `${prefix} ${transcript.trim()}`
        : transcript.trim();
    });
  }
};


    recognition.onerror = (event) => {
      if (event.error !== "no-speech" && event.error !== "aborted") {
        setError(`Microphone error: ${event.error}`);
      }
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (err) {
      setListening(false);
      setError("Could not start the microphone. Please try again.");
    }
  }

  // SPEAKER: AI text to speech
  function speakResponse(text) {
    if (!voiceOutputRef.current || !window.speechSynthesis) return;

    window.speechSynthesis.cancel();

    const cleanText = text
      .replace(/```[\s\S]*?```/g, " Code block omitted. ")
      .replace(/https?:\/\/\S+/g, "link")
      .replace(/[*_#`]/g, "");

    const utterance = new SpeechSynthesisUtterance(cleanText);

    utterance.lang = voiceLanguage;
    utterance.rate = 1;
    utterance.pitch = 0.9;
    utterance.volume = 1;

    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);

    window.speechSynthesis.speak(utterance);
  }

  function stopSpeaking() {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  }

  function addFiles(selectedFiles) {
    const incoming = Array.from(selectedFiles);

    const validFiles = incoming.filter((file) => {
      const extension = "." + file.name.split(".").pop().toLowerCase();

      if (!ACCEPTED_FILES.split(",").includes(extension)) {
        setError(`Unsupported file type: ${file.name}`);
        return false;
      }

      if (file.size > 5 * 1024 * 1024) {
        setError(`${file.name} is larger than 5 MB.`);
        return false;
      }

      return true;
    });

    setFiles((previous) => {
      const combined = [...previous];

      for (const file of validFiles) {
        const alreadyAdded = combined.some(
          (item) =>
            item.name === file.name &&
            item.size === file.size &&
            item.lastModified === file.lastModified
        );

        if (!alreadyAdded && combined.length < 5) {
          combined.push(file);
        }
      }

      if (combined.length >= 5 && previous.length + validFiles.length > 5) {
        setError("You can attach a maximum of 5 files.");
      }

      return combined;
    });
  }

  function removeFile(index) {
    setFiles((previous) => previous.filter((_, i) => i !== index));
  }

  async function sendMessage(event) {
    event?.preventDefault();

    const message = input.trim();

    if ((!message && files.length === 0) || loading) return;

    setError("");
    stopSpeaking();

    const userMessage = {
      id: Date.now(),
      role: "user",
      content: message || "Please analyse my uploaded files.",
      files: files.map((file) => ({
        name: file.name,
        size: file.size,
      })),
    };

    setMessages((previous) => [...previous, userMessage]);

    const currentFiles = [...files];

    setInput("");
    setFiles([]);
    setLoading(true);

    try {
      let response;

      if (currentFiles.length > 0) {
        const formData = new FormData();

        formData.append("message", message);

        currentFiles.forEach((file) => {
          formData.append("files", file);
        });

        response = await fetch(`${API_URL}/chat-with-files`, {
          method: "POST",
          body: formData,
        });
      } else {
        response = await fetch(`${API_URL}/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ message }),
        });
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Something went wrong.");
      }

      const answer =
        data.response || "I couldn't generate a response.";

      setMessages((previous) => [
        ...previous,
        {
          id: Date.now() + 1,
          role: "assistant",
          content: answer,
        },
      ]);

      // Speak the AI answer automatically when enabled.
      speakResponse(answer);
    } catch (err) {
      setMessages((previous) => [
        ...previous,
        {
          id: Date.now() + 1,
          role: "assistant",
          content: `Sorry, I couldn't complete your request. ${err.message}`,
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
      textareaRef.current?.focus();
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    addFiles(event.dataTransfer.files);
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return (
    <div
      className="app-shell"
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
    >
      {/* SIDEBAR */}
      <aside className={`sidebar ${sidebarOpen ? "" : "sidebar-hidden"}`}>
        <div className="sidebar-top">
          <div className="brand">
            <div className="brand-icon">R</div>
            <span>
              RECALLGUARD<span className="brand-ai"> AI</span>
            </span>
          </div>

          <button
            className="icon-button sidebar-toggle"
            onClick={() => setSidebarOpen(false)}
            title="Close sidebar"
          >
            ‹
          </button>
        </div>

        <button className="new-chat-button" onClick={startNewChat}>
          <span>＋</span> New chat
        </button>

        <div className="sidebar-section-title">YOUR WORKSPACE</div>

        <button className="nav-item active" onClick={startNewChat}>
          <span>◈</span> AI Assistant
        </button>

        <div className="sidebar-section-title history-heading">
          RECENT CHATS
        </div>

        {messages.length > 0 ? (
          <button className="history-item" title="Current conversation">
            <span>◌</span>
            <span className="history-text">
              {messages.find((item) => item.role === "user")?.content ||
                "New conversation"}
            </span>
          </button>
        ) : (
          <p className="empty-history">
            Your conversations will appear here.
          </p>
        )}

        <div className="sidebar-bottom">
          <div className="profile-avatar">SP</div>
          <div className="profile-info">
            <strong>RECALLGUARD</strong>
            <span>Personal workspace</span>
          </div>
          <span className="settings-icon">⚙</span>
        </div>
      </aside>

      {/* MAIN CHAT AREA */}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            {!sidebarOpen && (
              <button
                className="icon-button"
                onClick={() => setSidebarOpen(true)}
                title="Open sidebar"
              >
                ☰
              </button>
            )}

            <span className="topbar-title">AI Assistant</span>
            <span className="model-label">Groq AI</span>
          </div>

          <div className="topbar-right">
            <span className="online-dot"></span>
            <span>Local development</span>
          </div>
        </header>

        <section className="chat-area">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <div className="welcome-logo">R</div>

              <h1>How can I help you today?</h1>

              <p className="welcome-subtitle">
                Ask anything, analyse documents, or explore your code with
                RECALLGUARD-AI.
              </p>

              <div className="suggestion-grid">
                <button
                  className="suggestion-card"
                  onClick={() =>
                    setInput("Explain artificial intelligence in simple words.")
                  }
                >
                  <span className="suggestion-icon">✦</span>
                  <strong>Learn something</strong>
                  <span>Explain a difficult topic simply</span>
                </button>

                <button
                  className="suggestion-card"
                  onClick={() => setInput("Help me debug my code.")}
                >
                  <span className="suggestion-icon">⌘</span>
                  <strong>Debug my code</strong>
                  <span>Find and explain programming errors</span>
                </button>

                <button
                  className="suggestion-card"
                  onClick={() => setInput("Summarise my uploaded document.")}
                >
                  <span className="suggestion-icon">▤</span>
                  <strong>Analyse documents</strong>
                  <span>Summarise files and answer questions</span>
                </button>

                <button
                  className="suggestion-card"
                  onClick={() => setInput("Help me investigate this incident.")}
                >
                  <span className="suggestion-icon">◎</span>
                  <strong>Investigate</strong>
                  <span>Organise information and find insights</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="messages-container">
              {messages.map((message) => (
                <article
                  className={`message-row ${message.role}`}
                  key={message.id}
                >
                  <div className={`message-avatar ${message.role}`}>
                    {message.role === "user" ? "SP" : "R"}
                  </div>

                  <div className="message-body">
                    <div className="message-author">
                      {message.role === "user" ? "You" : "RECALLGUARD-AI"}
                    </div>

                    <div
                      className={`message-content ${
                        message.isError ? "error-message" : ""
                      }`}
                    >
                      {message.content}
                    </div>

                    {message.role === "assistant" && !message.isError && (
                      <button
                        type="button"
                        className="message-speak-button"
                        onClick={() => speakResponse(message.content)}
                        title="Read this answer aloud"
                      >
                        🔊 Read aloud
                      </button>
                    )}

                    {message.files?.length > 0 && (
                      <div className="message-file-list">
                        {message.files.map((file, index) => (
                          <div className="message-file" key={index}>
                            <span>▤</span>
                            <div>
                              <strong>{file.name}</strong>
                              <small>{formatSize(file.size)}</small>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              ))}

              {loading && (
                <div className="message-row assistant">
                  <div className="message-avatar assistant">R</div>
                  <div className="message-body">
                    <div className="message-author">RECALLGUARD-AI</div>
                    <div className="typing-indicator">
                      <span></span><span></span><span></span>
                    </div>
                    <small className="thinking-text">
                      Analysing your request...
                    </small>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          )}
        </section>

        {/* COMPOSER */}
        <div className="composer-section">
          {error && (
            <div className="error-notice">
              {error}
              <button onClick={() => setError("")}>×</button>
            </div>
          )}

          {files.length > 0 && (
            <div className="attachment-list">
              {files.map((file, index) => (
                <div className="attachment-card" key={`${file.name}-${index}`}>
                  <div className="attachment-icon">▤</div>
                  <div className="attachment-info">
                    <strong>{file.name}</strong>
                    <small>{formatSize(file.size)}</small>
                  </div>
                  <button
                    className="remove-file"
                    onClick={() => removeFile(index)}
                    title="Remove file"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <form className="composer" onSubmit={sendMessage}>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_FILES}
              multiple
              hidden
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = "";
              }}
            />

            <button
              type="button"
              className="attach-button"
              title="Attach files"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading || files.length >= 5}
            >
              +
            </button>

            <textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message RECALLGUARD-AI..."
              rows={1}
              disabled={loading}
            />

            {/* MICROPHONE BUTTON */}
            <button
              type="button"
              className={`mic-button ${listening ? "mic-listening" : ""}`}
              onClick={startListening}
              disabled={!voiceSupported || loading}
              title={
                listening
                  ? "Stop listening"
                  : "Speak to RECALLGUARD-AI"
              }
            >
              {listening ? "■" : "🎙"}
            </button>

            <button
              type="submit"
              className="send-button"
              disabled={loading || (!input.trim() && files.length === 0)}
              title="Send message"
            >
              ↑
            </button>
          </form>

          {/* VOICE CONTROLS */}
          <div className="voice-controls">
            <label className="voice-language-control">
              Voice language
              <select
                value={voiceLanguage}
                onChange={(event) => setVoiceLanguage(event.target.value)}
                disabled={listening || speaking}
              >
                <option value="en-IN">English (India)</option>
                <option value="te-IN">Telugu</option>
              </select>
            </label>

            <button
              type="button"
              className={`voice-toggle-button ${
                voiceOutput ? "voice-enabled" : ""
              }`}
              onClick={() => setVoiceOutput((previous) => !previous)}
              title="Toggle spoken AI responses"
            >
              {voiceOutput ? "🔊 Voice replies ON" : "🔇 Voice replies OFF"}
            </button>

            {speaking && (
              <button
                type="button"
                className="voice-stop-button"
                onClick={stopSpeaking}
              >
                ■ Stop speaking
              </button>
            )}

            {listening && (
              <span className="listening-status">
                ● Listening...
              </span>
            )}

            {!voiceSupported && (
              <span className="voice-unavailable">
                Voice recognition unavailable in this browser.
              </span>
            )}
          </div>

          <div className="composer-footer">
            <span>＋ Attach files · PDF, DOCX, TXT, CSV and code</span>
            <span>
              RECALLGUARD-AI can make mistakes. Verify important information.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
