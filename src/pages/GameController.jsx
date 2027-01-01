import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Check, X, Eye, Send, Trophy, Loader2, Star } from "lucide-react";
import { socket } from "../socket";
import { OPTION_BG, OPTION_SHADOW, OPTION_LETTER } from "../constants/game";
import { saveGhostGame } from "../utils/ghostStorage";
import { apiFetch } from "../utils/api";
import { resolveServerUrl } from "../utils/url";

const BACKEND_URL = resolveServerUrl();
import "../styles/GameController.css";

const REACTIONS = ["🔥", "❤️", "😮", "😂", "👏"];

const POWERUP_DEFS = [
  { type: "fifty_fifty", icon: "🎯", label: "50/50"  },
  { type: "double",      icon: "⚡", label: "2×"      },
  { type: "shield",      icon: "🛡️", label: "Escudo" },
];

export default function GameController() {
  const { pin }  = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const myName   = location.state?.name || localStorage.getItem("join_name") || "Jugador";

  const [gameState,       setGameState]       = useState("waiting");
  const [currentOptions,  setCurrentOptions]  = useState([]);
  const [questionType,    setQuestionType]    = useState("single");
  const [selectedOptions, setSelectedOptions] = useState([]);
  const [lockedAnswer,    setLockedAnswer]    = useState(null); // immediate visual lock
  const [textAnswer,      setTextAnswer]      = useState("");
  const [sliderValue,     setSliderValue]     = useState(50);
  const [questionMeta,    setQuestionMeta]    = useState({ min: 0, max: 100 });
  const [resultData,      setResultData]      = useState({ isCorrect: false, pointsEarned: 0, totalScore: 0 });
  const [finalRank,       setFinalRank]       = useState(0);
  const [podiumStep,      setPodiumStep]      = useState(0);
  const [teamResults,     setTeamResults]     = useState(null); // team mode
  const [reviewData,      setReviewData]      = useState([]);
  const [showReview,      setShowReview]      = useState(false);
  const [questionTime, setQuestionTime] = useState(20);
  const ghostCaptureRef  = useRef([]);
  const questionLogRef   = useRef([]);
  const hasAnsweredRef       = useRef(false); // synchronous guard against double-submit
  const pendingSubmitRef     = useRef(null);  // timeout handle — cancelled if reveal arrives first
  const hasGameOverRef       = useRef(false); // idempotent guard — server retries final_results
  const finalResultsHandlerRef = useRef(null); // HTTP polling fallback
  const lastReactionRef      = useRef(0);     // rate-limit: 1 reaction per 2 s
  const podiumTimersRef      = useRef([]);
  const pointerStartRef      = useRef(null);

  const [powerUpsEnabled, setPowerUpsEnabled] = useState(false);
  const [usedPowerups,    setUsedPowerups]    = useState({ fifty_fifty: false, double: false, shield: false });
  const [examMode,        setExamMode]        = useState(false);
  const examModeRef = useRef(false);

  // Tournament state
  const [opponent,          setOpponent]          = useState(null); // { name, avatar }
  const [tournamentResult,  setTournamentResult]  = useState(null); // "advancing" | "eliminated"

  // Draw It
  const canvasRef       = useRef(null);
  const isDrawingRef    = useRef(false);
  const [drawColor,  setDrawColor]  = useState("#1a1a1a");
  const [isEraser,   setIsEraser]   = useState(false);
  const [hasDrawn,   setHasDrawn]   = useState(false);
  const [eliminatedOpts,  setEliminatedOpts]  = useState([]);
  const [armedPowerup,    setArmedPowerup]    = useState(null);

  // Init draw canvas white background when draw question appears
  useEffect(() => {
    if (questionType !== "draw" || gameState !== "answering") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, [questionType, gameState]);

  // Reconnect
  useEffect(() => {
    const rejoin = () => socket.emit("join_room", { roomCode: pin, playerName: myName });
    socket.on("connect", rejoin);
    if (socket.connected) rejoin();
    return () => socket.off("connect", rejoin);
  }, [pin, myName]);

  // ─── Bloquear scroll del viewport en todas las pantallas activas del alumno ───
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    if (!showReview) {
      window.scrollTo(0, 0);
      html.style.overflow = "hidden";
      html.style.overscrollBehavior = "none";
      body.style.overflow = "hidden";
      body.style.overscrollBehavior = "none";
      body.style.height = "100dvh";
    } else {
      html.style.overflow = "";
      html.style.overscrollBehavior = "";
      body.style.overflow = "";
      body.style.overscrollBehavior = "";
      body.style.height = "";
    }
    return () => {
      html.style.overflow = "";
      html.style.overscrollBehavior = "";
      body.style.overflow = "";
      body.style.overscrollBehavior = "";
      body.style.height = "";
    };
  }, [showReview]);

  // Single fallback while in "result" state: waits 2 s so normal Socket.IO
  // transitions cause zero extra requests, then polls /game-state/:pin every 2.5 s.
  useEffect(() => {
    if (gameState !== "result") return;
    let active = true;
    let intervalId = null;

    const poll = async () => {
      if (!active || hasGameOverRef.current) return;
      if (!socket.connected) socket.connect();
      try {
        const res = await apiFetch(`/game-state/${pin}`);
        if (!res.ok || !active) return;
        const data = await res.json();
        if (data.status === "over" && Array.isArray(data.players) && finalResultsHandlerRef.current) {
          finalResultsHandlerRef.current(data.players);
          if (Array.isArray(data.teams)) setTeamResults(data.teams);
        }
      } catch { /* ignorar errores de red */ }
    };

    const startTimer = window.setTimeout(() => {
      if (!active || hasGameOverRef.current) return;
      poll();
      intervalId = window.setInterval(poll, 2500);
    }, 2000);

    return () => {
      active = false;
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [gameState, pin]);

  // Game events
  useEffect(() => {
    const onNewQuestion = (q) => {
      if (pendingSubmitRef.current) {
        clearTimeout(pendingSubmitRef.current);
        pendingSubmitRef.current = null;
      }
      hasGameOverRef.current = false;
      const type = q?.type || "single";
      const hasOptions = Array.isArray(q?.options) && q.options.length > 0;
      const optionless = type === "text" || type === "slider" || type === "draw";

      if (hasOptions || optionless) {
        ghostCaptureRef.current.push(q);
        questionLogRef.current.push({
          question: q.question || "",
          type: q.type || "single",
          options: q.options || [],
          answer: q.answer,
          image: q.image || null,
          myAnswer: null,
          isCorrect: false,
          pointsEarned: 0,
        });
        const min = q.min ?? 0;
        const max = q.max ?? 100;
        setQuestionTime(q.time || 20);
        hasAnsweredRef.current = false;
        setLockedAnswer(null);
        setCurrentOptions(q.options || []);
        setQuestionType(type);
        setSelectedOptions([]);
        setTextAnswer("");
        setHasDrawn(false);
        setIsEraser(false);
        setSliderValue(Math.round((min + max) / 2));
        setQuestionMeta({ min, max });
        setEliminatedOpts([]);
        setArmedPowerup(null);
        if (q.powerUpsEnabled) setPowerUpsEnabled(true);
        if (q.examMode) { examModeRef.current = true; setExamMode(true); }
        setGameState("answering");
      } else {
        setGameState("waiting");
      }
    };

    const onAnswerResult = (result) => {
      setResultData(result);
      const ll = questionLogRef.current;
      if (ll.length > 0) {
        ll[ll.length - 1].isCorrect   = result.isCorrect   ?? false;
        ll[ll.length - 1].pointsEarned = result.pointsEarned ?? 0;
      }
    };
    const onRevealResults = () => {
      if (hasGameOverRef.current) return;
      if (pendingSubmitRef.current) {
        clearTimeout(pendingSubmitRef.current);
        pendingSubmitRef.current = null;
      }
      // Exam mode: skip feedback, stay on neutral waiting screen
      if (examModeRef.current) {
        setGameState("waiting");
        return;
      }
      setGameState("result");
    };

    const onFinalResults = (sortedList) => {
      if (hasGameOverRef.current) return;
      hasGameOverRef.current = true;
      if (pendingSubmitRef.current) {
        clearTimeout(pendingSubmitRef.current);
        pendingSubmitRef.current = null;
      }
      try { saveGhostGame(ghostCaptureRef.current); } catch { /* no-op en contextos HTTP */ }
      const myIndex = sortedList.findIndex(p => p.name === myName);
      setFinalRank(myIndex + 1);

      // Save session if student is logged in (fire-and-forget)
      const studentToken = localStorage.getItem("studentToken");
      if (studentToken && myIndex !== -1) {
        const log = questionLogRef.current;
        fetch(`${BACKEND_URL}/student/session`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${studentToken}` },
          body: JSON.stringify({
            roomCode: pin,
            score: sortedList[myIndex].score || 0,
            rank: myIndex + 1,
            totalPlayers: sortedList.length,
            correctAnswers: log.filter(q => q.isCorrect).length,
            totalQuestions: log.length,
          }),
        }).catch(() => {});
      }
      if (myIndex !== -1) {
        setResultData(prev => ({ ...prev, myTime: sortedList[myIndex].timeAccumulated }));
      }

      const [p1, p2, p3] = sortedList;
      const isTripleTie = p1 && p2 && p3 && p1.score === p2.score && p2.score === p3.score && p1.score > 0;
      const isDoubleTie = p1 && p2 && p1.score === p2.score && p1.score > 0;
      setGameState("game_over");
      setReviewData([...questionLogRef.current]);
      podiumTimersRef.current.forEach(clearTimeout);
      podiumTimersRef.current = [];
      if (isTripleTie) {
        podiumTimersRef.current.push(setTimeout(() => setPodiumStep(3), 8000));
      } else if (isDoubleTie) {
        podiumTimersRef.current.push(setTimeout(() => setPodiumStep(1), 3000));
        podiumTimersRef.current.push(setTimeout(() => setPodiumStep(3), 8000));
      } else {
        podiumTimersRef.current.push(setTimeout(() => setPodiumStep(1), 3000));
        podiumTimersRef.current.push(setTimeout(() => setPodiumStep(2), 6000));
        podiumTimersRef.current.push(setTimeout(() => setPodiumStep(3), 10000));
      }
    };

    finalResultsHandlerRef.current = onFinalResults;

    const onGameCancelled = () => navigate("/join");

    const onTeamResults = (teams) => setTeamResults(teams);

    const onPowerupApplied = ({ type, eliminated }) => {
      if (type === "fifty_fifty" && eliminated) setEliminatedOpts(eliminated);
      else if (type === "double" || type === "shield") setArmedPowerup(type);
    };

    const onTournamentOpponent = ({ opponent: opp }) => {
      setOpponent(opp);
      setTournamentResult(null); // clear result from previous round
    };

    const onTournamentRoundResult = ({ result }) => {
      setTournamentResult(result); // "advancing" | "eliminated"
    };

    socket.on("new_question",             onNewQuestion);
    socket.on("answer_result",            onAnswerResult);
    socket.on("reveal_results",           onRevealResults);
    socket.on("final_results",            onFinalResults);
    socket.on("team_results",             onTeamResults);
    socket.on("game_cancelled",           onGameCancelled);
    socket.on("powerup_applied",          onPowerupApplied);
    socket.on("tournament_opponent",      onTournamentOpponent);
    socket.on("tournament_round_result",  onTournamentRoundResult);

    return () => {
      if (pendingSubmitRef.current) {
        clearTimeout(pendingSubmitRef.current);
        pendingSubmitRef.current = null;
      }
      podiumTimersRef.current.forEach(clearTimeout);
      podiumTimersRef.current = [];
      socket.off("new_question",             onNewQuestion);
      socket.off("answer_result",            onAnswerResult);
      socket.off("reveal_results",           onRevealResults);
      socket.off("final_results",            onFinalResults);
      socket.off("team_results",             onTeamResults);
      socket.off("game_cancelled",           onGameCancelled);
      socket.off("powerup_applied",          onPowerupApplied);
      socket.off("tournament_opponent",      onTournamentOpponent);
      socket.off("tournament_round_result",  onTournamentRoundResult);
    };
  }, [myName, navigate, pin]);

  const handleTapPointerDown = (e) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };

  const handleTapPointerUp = (e, cb) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (dx * dx + dy * dy <= 144) cb();
  };

  const handleTapPointerCancel = () => {
    pointerStartRef.current = null;
  };

  const handleOptionClick = (option) => {
    if (gameState !== "answering" || hasAnsweredRef.current) return;
    if (questionType === "multi") {
      setSelectedOptions(prev =>
        prev.includes(option) ? prev.filter(o => o !== option) : [...prev, option]
      );
    } else {
      hasAnsweredRef.current = true;
      setLockedAnswer(option);
      const llc = questionLogRef.current;
      if (llc.length > 0) llc[llc.length - 1].myAnswer = option;
      socket.emit("submit_answer", { roomCode: pin, playerName: myName, answer: option });
      pendingSubmitRef.current = setTimeout(() => {
        pendingSubmitRef.current = null;
        setGameState("submitted");
      }, 50);
    }
  };

  const submitToServer = (answerData) => {
    if (hasAnsweredRef.current) return;
    hasAnsweredRef.current = true;
    setLockedAnswer(String(answerData));
    const lls = questionLogRef.current;
    if (lls.length > 0) lls[lls.length - 1].myAnswer = answerData;
    socket.emit("submit_answer", { roomCode: pin, playerName: myName, answer: answerData });
    pendingSubmitRef.current = setTimeout(() => {
      pendingSubmitRef.current = null;
      setGameState("submitted");
    }, 50);
  };

  const handlePowerup = (type) => {
    if (usedPowerups[type]) return;
    setUsedPowerups(prev => ({ ...prev, [type]: true }));
    socket.emit("use_powerup", { roomCode: pin, playerName: myName, type });
  };

  const handleReaction = useCallback((emoji) => {
    const now = Date.now();
    if (now - lastReactionRef.current < 2000) return;
    lastReactionRef.current = now;
    socket.emit("send_reaction", { roomCode: pin, emoji });
  }, [pin]);

  // ─── Power-up bar (visible during answering, option-based questions) ───
  const powerupBar = powerUpsEnabled && gameState === "answering" && currentOptions.length > 0
    ? (
        <div className="gc-powerups" role="group" aria-label="Power-ups">
          {POWERUP_DEFS.map(({ type, icon, label }) => {
            const used     = usedPowerups[type];
            const armed    = armedPowerup === type;
            const disabled = type === "fifty_fifty" && currentOptions.length < 3;
            return (
              <button
                key={type}
                className={`gc-powerup-btn${used ? " gc-powerup-btn--used" : ""}${armed ? " gc-powerup-btn--armed" : ""}`}
                onClick={() => !used && !disabled && handlePowerup(type)}
                disabled={used || disabled}
                aria-label={used ? `${label} — ya usado` : `Usar ${label}`}
                aria-pressed={armed}
              >
                <span className="gc-powerup-icon" aria-hidden="true">{icon}</span>
                <span className="gc-powerup-label">{label}</span>
              </button>
            );
          })}
        </div>
      )
    : null;

  // ─── Reaction bar portal (mounts to body, visible during active game) ──
  // Reacciones solo cuando ya respondió o espera — nunca durante answering
  const isActiveGame = (gameState === "waiting" || gameState === "submitted" || gameState === "result") && !showReview;
  const reactionPortal = isActiveGame
    ? createPortal(
        <div className="gc-reactions" aria-label="Reacciones en vivo">
          {REACTIONS.map(emoji => (
            <button
              key={emoji}
              className="gc-reaction-btn"
              onClick={() => handleReaction(emoji)}
              aria-label={`Reacción ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>,
        document.body
      )
    : null;

  // ─── Answering ───────────────────────────────────────
  if (gameState === "answering") {

    // ── Respuesta escrita ──────────────────────────────
    if (questionType === "text") {
      return (
        <>
          <div className="gc-play">
            <div className="gc-info-bar">Escribe tu respuesta</div>
            <div className="gc-timer-track" aria-hidden="true"><div className="gc-timer-fill" style={{ animationDuration: `${questionTime}s` }} /></div>
            <div className="gc-text-area">
              <input
                className="gc-text-input"
                type="text"
                value={textAnswer}
                onChange={(e) => setTextAnswer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && textAnswer.trim()) submitToServer(textAnswer.trim().toLowerCase());
                }}
                placeholder="Escribe aquí..."
                maxLength={100}
                autoFocus
                autoComplete="off"
              />
              <motion.button
                className={`gc-submit${textAnswer.trim() ? " gc-submit--ready" : ""}`}
                onClick={() => textAnswer.trim() && submitToServer(textAnswer.trim().toLowerCase())}
                disabled={!textAnswer.trim()}
                initial={{ y: 60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                aria-label="Enviar respuesta"
              >
                <Send size={16} aria-hidden="true" />
                <span>Enviar respuesta</span>
              </motion.button>
            </div>
          </div>
          {reactionPortal}
        </>
      );
    }

    // ── Dibujo libre ───────────────────────────────────
    if (questionType === "draw") {
      const DRAW_COLORS = ["#1a1a1a","#e74c3c","#2980b9","#27ae60","#f39c12","#8e44ad"];

      const getPos = (e, canvas) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width  / rect.width;
        const scaleY = canvas.height / rect.height;
        const src = e.touches ? e.touches[0] : e;
        return { x: (src.clientX - rect.left) * scaleX, y: (src.clientY - rect.top) * scaleY };
      };

      const onStartDraw = (e) => {
        e.preventDefault();
        const canvas = canvasRef.current;
        if (!canvas) return;
        const pos = getPos(e, canvas);
        const ctx = canvas.getContext("2d");
        isDrawingRef.current = true;
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
      };

      const onDraw = (e) => {
        if (!isDrawingRef.current) return;
        e.preventDefault();
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        const pos = getPos(e, canvas);
        ctx.strokeStyle = isEraser ? "#ffffff" : drawColor;
        ctx.lineWidth   = isEraser ? 28 : 5;
        ctx.lineCap     = "round";
        ctx.lineJoin    = "round";
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        if (!hasDrawn) setHasDrawn(true);
      };

      const onEndDraw = () => { isDrawingRef.current = false; };

      const clearCanvas = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        setHasDrawn(false);
      };

      const submitDraw = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const imageData = canvas.toDataURL("image/jpeg", 0.72);
        socket.emit("submit_draw", {
          roomCode: pin,
          playerName: myName,
          avatar: localStorage.getItem("join_avatar") || "",
          imageData,
        });
        setGameState("submitted");
      };

      return (
        <>
          <div className="gc-play gc-play--draw">
            <div className="gc-info-bar">✏️ Dibuja tu respuesta</div>
            <div className="gc-timer-track" aria-hidden="true">
              <div className="gc-timer-fill" style={{ animationDuration: `${questionTime}s` }} />
            </div>

            <div className="gc-draw-wrap">
              <canvas
                ref={canvasRef}
                width={560}
                height={340}
                className="gc-draw-canvas"
                onMouseDown={onStartDraw}
                onMouseMove={onDraw}
                onMouseUp={onEndDraw}
                onMouseLeave={onEndDraw}
                onTouchStart={onStartDraw}
                onTouchMove={onDraw}
                onTouchEnd={onEndDraw}
                aria-label="Lienzo de dibujo"
                style={{ background: "#fff" }}
              />

              <div className="gc-draw-tools">
                <div className="gc-draw-colors">
                  {DRAW_COLORS.map(c => (
                    <button
                      key={c}
                      className={`gc-draw-color${drawColor === c && !isEraser ? " gc-draw-color--active" : ""}`}
                      style={{ background: c }}
                      onClick={() => { setDrawColor(c); setIsEraser(false); }}
                      aria-label={`Color ${c}`}
                    />
                  ))}
                </div>
                <div className="gc-draw-actions">
                  <button
                    className={`gc-draw-tool-btn${isEraser ? " gc-draw-tool-btn--active" : ""}`}
                    onClick={() => setIsEraser(v => !v)}
                    aria-pressed={isEraser}
                  >
                    Borrador
                  </button>
                  <button className="gc-draw-tool-btn" onClick={clearCanvas}>
                    Limpiar
                  </button>
                </div>
              </div>

              <motion.button
                className={`gc-submit${hasDrawn ? " gc-submit--ready" : ""}`}
                onClick={submitDraw}
                disabled={!hasDrawn}
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                aria-label="Enviar dibujo"
              >
                <Send size={16} aria-hidden="true" />
                <span>Enviar dibujo</span>
              </motion.button>
            </div>
          </div>
          {reactionPortal}
        </>
      );
    }

    // ── Deslizador numérico ────────────────────────────
    if (questionType === "slider") {
      return (
        <>
          <div className="gc-play">
            <div className="gc-info-bar">Desliza hasta tu respuesta</div>
            <div className="gc-timer-track" aria-hidden="true"><div className="gc-timer-fill" style={{ animationDuration: `${questionTime}s` }} /></div>
            <div className="gc-slider-area">
              <motion.div
                className="gc-slider-value"
                key={sliderValue}
                initial={{ scale: 0.85, opacity: 0.6 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.1 }}
                aria-live="polite"
              >
                {sliderValue}
              </motion.div>
              <input
                className="gc-slider-input"
                type="range"
                min={questionMeta.min}
                max={questionMeta.max}
                value={sliderValue}
                onChange={(e) => setSliderValue(Number(e.target.value))}
                aria-label={`Valor: ${sliderValue}`}
              />
              <div className="gc-slider-labels">
                <span>{questionMeta.min}</span>
                <span>{questionMeta.max}</span>
              </div>
              <motion.button
                className="gc-submit gc-submit--ready"
                onClick={() => submitToServer(String(sliderValue))}
                initial={{ y: 60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                aria-label="Confirmar valor"
              >
                <Send size={16} aria-hidden="true" />
                <span>Confirmar</span>
              </motion.button>
            </div>
          </div>
          {reactionPortal}
        </>
      );
    }

    // ── Escala 1–5 ────────────────────────────────────
    if (questionType === "scale") {
      return (
        <>
          <div className="gc-play">
            <div className="gc-info-bar">Selecciona tu valoración</div>
            <div className="gc-timer-track" aria-hidden="true"><div className="gc-timer-fill" style={{ animationDuration: `${questionTime}s` }} /></div>
            <div className="gc-scale-grid" role="group" aria-label="Escala de valoración">
              {["1","2","3","4","5"].map((n) => (
                <button
                  key={n}
                  className="gc-scale-btn"
                  onPointerDown={handleTapPointerDown}
                  onPointerUp={(e) => handleTapPointerUp(e, () => submitToServer(n))}
                  onPointerCancel={handleTapPointerCancel}
                  onClick={(e) => { if (e.detail === 0) submitToServer(n); }}
                  aria-label={`Valoración ${n} de 5`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          {reactionPortal}
        </>
      );
    }

    // ── Opciones (single | multi | tf | poll) ─────────
    if (!currentOptions.length) {
      return (
        <div className="gc-state gc-state--waiting">
          <div className="gc-bg" aria-hidden="true">
            <div className="gc-blob gc-blob-1" /><div className="gc-blob gc-blob-2" /><div className="gc-blob gc-blob-3" />
          </div>
          <Loader2 size={36} className="gc-spinner-icon" aria-hidden="true" />
          <p className="gc-state-title">Sincronizando...</p>
        </div>
      );
    }

    return (
      <>
      <div className="gc-play">
        {/* Instruction bar */}
        <div className="gc-info-bar">
          {questionType === "multi"
            ? "Selecciona dos opciones"
            : questionType === "poll"
            ? "Comparte tu opinión"
            : "Elige tu respuesta"}
        </div>

        <div className="gc-timer-track" aria-hidden="true"><div className="gc-timer-fill" style={{ animationDuration: `${questionTime}s` }} /></div>

        {/* 2×2 or 1×2 button grid */}
        <div className={`gc-grid${currentOptions.length === 2 ? " gc-grid--2" : ""}`} role="group" aria-label="Opciones de respuesta">
          {currentOptions.map((opt, i) => {
            const isSelected   = selectedOptions.includes(opt);
            const isDimmed     = questionType === "multi" && selectedOptions.length > 0 && !isSelected;
            const isChosen     = lockedAnswer === opt;
            const isLocked     = !!lockedAnswer;
            const isEliminated = eliminatedOpts.includes(i);

            return (
              <button
                key={i}
                className={`gc-btn${isSelected ? " gc-btn--selected" : ""}${isDimmed ? " gc-btn--dimmed" : ""}${isLocked ? (isChosen ? " gc-btn--locked-chosen" : " gc-btn--locked") : ""}${isEliminated ? " gc-btn--eliminated" : ""}`}
                style={{
                  background: OPTION_BG[i],
                  boxShadow:  `inset 0 -7px 0 ${OPTION_SHADOW[i]}`,
                }}
                onPointerDown={handleTapPointerDown}
                onPointerUp={(e) => handleTapPointerUp(e, () => handleOptionClick(opt))}
                onPointerCancel={handleTapPointerCancel}
                onClick={(e) => { if (e.detail === 0) handleOptionClick(opt); }}
                aria-label={`Opción ${OPTION_LETTER[i]}`}
                aria-pressed={isSelected || isChosen}
                disabled={isLocked || isEliminated}
              >
                <span className="gc-btn-letter">{OPTION_LETTER[i]}</span>
                {(isSelected || isChosen) && (
                  <span className="gc-btn-check" aria-hidden="true">
                    <Check size={18} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Multi submit */}
        {questionType === "multi" && (
          <motion.button
            className={`gc-submit${selectedOptions.length > 0 ? " gc-submit--ready" : ""}`}
            onClick={() => selectedOptions.length > 0 && submitToServer(selectedOptions)}
            disabled={selectedOptions.length === 0}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0,  opacity: 1 }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Enviar selección"
          >
            <Send size={16} aria-hidden="true" />
            <span>Enviar respuesta</span>
          </motion.button>
        )}
      {powerupBar}
      </div>
      {reactionPortal}
    </>
    );
  }

  // ─── Waiting (between questions) ─────────────────────
  if (gameState === "waiting") {
    // Tournament round result screen
    if (tournamentResult) {
      const advancing = tournamentResult === "advancing";
      return (
        <div className={`gc-state ${advancing ? "gc-state--correct" : "gc-state--wrong"}`} role="status">
          <div className="gc-bg" aria-hidden="true">
            <div className="gc-blob gc-blob-1" /><div className="gc-blob gc-blob-2" /><div className="gc-blob gc-blob-3" />
          </div>
          <div className={`gc-state-icon-wrap ${advancing ? "gc-state-icon-wrap--correct gc-anim-pop" : "gc-state-icon-wrap--wrong"}`} aria-hidden="true">
            {advancing ? <Trophy size={34} strokeWidth={2.5} /> : <X size={34} strokeWidth={3} />}
          </div>
          <h2 className="gc-state-title">
            {advancing ? "¡Avanzas!" : "Eliminado"}
          </h2>
          <p className="gc-state-sub">
            {advancing ? "Sigues en el torneo — espera la siguiente ronda" : "Has sido eliminado de la competencia"}
          </p>
          {opponent && (
            <div className="gc-tournament-rival gc-tournament-rival--result">
              <span className="gc-tournament-rival-label">Tu rival era:</span>
              <span className="gc-tournament-rival-name">{opponent.name}</span>
            </div>
          )}
        </div>
      );
    }

    return (
      <>
        <div className="gc-state gc-state--waiting" role="status" aria-live="polite">
          <div className="gc-bg" aria-hidden="true">
            <div className="gc-blob gc-blob-1" /><div className="gc-blob gc-blob-2" /><div className="gc-blob gc-blob-3" />
          </div>
          {opponent && (
            <div className="gc-tournament-rival" aria-label={`Tu rival: ${opponent.name}`}>
              <span className="gc-tournament-rival-label">🏆 Tu rival:</span>
              <span className="gc-tournament-rival-name">{opponent.name}</span>
            </div>
          )}
          <div className="gc-state-icon-wrap gc-state-icon-wrap--neutral gc-waiting-icon" aria-hidden="true">
            <Eye size={32} />
          </div>
          <h2 className="gc-state-title gc-waiting-title">
            ¡Atento a la pantalla!
          </h2>
          <p className="gc-state-sub gc-waiting-sub">
            {examMode ? "Puntaje revelado al finalizar el examen" : "La siguiente pregunta está por salir"}
          </p>
          <div className="gc-name-chip gc-waiting-chip" aria-label={`Jugando como ${myName}`}>
            {myName}
          </div>
        </div>
        {reactionPortal}
      </>
    );
  }

  // ─── Submitted ───────────────────────────────────────
  if (gameState === "submitted") {
    return (
      <>
        <div className="gc-state gc-state--waiting" role="status" aria-live="polite">
          <div className="gc-bg" aria-hidden="true">
            <div className="gc-blob gc-blob-1" /><div className="gc-blob gc-blob-2" /><div className="gc-blob gc-blob-3" />
          </div>
          <div className="gc-state-icon-wrap gc-state-icon-wrap--primary gc-anim-pop" aria-hidden="true">
            <Check size={34} strokeWidth={3} />
          </div>
          <h2 className="gc-state-title gc-anim-fade-up">¡Respuesta enviada!</h2>
          <div className="gc-dots gc-anim-fade" aria-hidden="true">
            <span className="gc-dot" /><span className="gc-dot" /><span className="gc-dot" />
          </div>
          <p className="gc-state-sub gc-anim-fade">Esperando al resto...</p>
        </div>
        {reactionPortal}
      </>
    );
  }

  // ─── Result ──────────────────────────────────────────
  if (gameState === "result") {
    // Encuesta / escala — pantalla neutra, sin correcto/incorrecto
    if (questionType === "poll" || questionType === "scale") {
      return (
        <>
          <div className="gc-state gc-state--waiting" role="status">
            <div className="gc-bg" aria-hidden="true">
              <div className="gc-blob gc-blob-1" /><div className="gc-blob gc-blob-2" /><div className="gc-blob gc-blob-3" />
            </div>
            <div className="gc-state-icon-wrap gc-state-icon-wrap--primary gc-anim-pop" aria-hidden="true">
              <Check size={34} strokeWidth={3} />
            </div>
            <h1 className="gc-state-title gc-result-title-anim">
              ¡Respuesta registrada!
            </h1>
            <p className="gc-total-score gc-result-score-anim">
              Total: <strong>{resultData.totalScore} pts</strong>
            </p>
          </div>
          {reactionPortal}
        </>
      );
    }

    const isCorrect = resultData.isCorrect;
    return (
      <>
      <div className={`gc-state gc-state--result ${isCorrect ? "gc-state--correct" : "gc-state--incorrect"}`}>
        <div className="gc-result-circle gc-result-circle-anim" aria-hidden="true">
          {isCorrect
            ? <Check size={44} strokeWidth={3} />
            : <X     size={44} strokeWidth={3} />
          }
        </div>

        <h1 className="gc-result-title gc-result-title-anim">
          {isCorrect ? "¡Correcto!" : "¡Incorrecto!"}
        </h1>

        <div className="gc-points-card gc-result-card-anim">
          <span className="gc-points-label">Puntos ganados</span>
          <span className="gc-points-value">+{resultData.pointsEarned}</span>
        </div>

        <p className="gc-total-score gc-result-score-anim">
          Total: <strong>{resultData.totalScore} pts</strong>
        </p>

      </div>
      {reactionPortal}
      </>
    );
  }

  // ─── Review ──────────────────────────────────────────
  if (showReview) {
    const correctCount = reviewData.filter(q => q.isCorrect).length;
    return (
      <div className="gc-review">
        <div className="gc-review-header">
          <button className="gc-review-back" onClick={() => setShowReview(false)}>
            ← Volver
          </button>
          <h1 className="gc-review-title">Mis respuestas</h1>
          <span className="gc-review-count">{correctCount}/{reviewData.length}</span>
        </div>

        <div className="gc-review-list">
          {reviewData.map((item, idx) => {
            const isPoll      = item.type === "poll" || item.type === "scale";
            const isOptionless = item.options.length === 0;

            return (
              <div
                key={idx}
                className={`gc-review-card${
                  isPoll         ? ""
                  : item.isCorrect ? " gc-review-card--correct"
                  :                  " gc-review-card--incorrect"
                }`}
              >
                {/* Card header */}
                <div className="gc-review-card-top">
                  <span className="gc-review-num">#{idx + 1}</span>
                  {!isPoll && (
                    <span className={`gc-review-badge gc-review-badge--${item.myAnswer === null ? "skip" : item.isCorrect ? "correct" : "wrong"}`}>
                      {item.myAnswer === null ? "Sin respuesta" : item.isCorrect ? "Correcto" : "Incorrecto"}
                    </span>
                  )}
                  {item.pointsEarned > 0 && (
                    <span className="gc-review-pts">+{item.pointsEarned} pts</span>
                  )}
                </div>

                {/* Image */}
                {item.image && (
                  <img src={item.image} alt="" className="gc-review-img" loading="lazy" />
                )}

                {/* Question text */}
                <p className="gc-review-question">{item.question}</p>

                {/* Options */}
                {!isOptionless && (
                  <div className="gc-review-options">
                    {item.options.map((opt, oi) => {
                      const isCorrectOpt = !isPoll && (
                        Array.isArray(item.answer)
                          ? item.answer.includes(opt)
                          : item.answer === opt
                      );
                      const isMyAnswer = Array.isArray(item.myAnswer)
                        ? item.myAnswer.includes(opt)
                        : item.myAnswer === opt;

                      let mod = "";
                      if (isCorrectOpt && isMyAnswer) mod = " gc-review-opt--chosen-correct";
                      else if (isCorrectOpt)           mod = " gc-review-opt--correct";
                      else if (isMyAnswer)             mod = " gc-review-opt--wrong";

                      return (
                        <div key={oi} className={`gc-review-opt${mod}`}>
                          <span className="gc-review-opt-letter">{OPTION_LETTER[oi]}</span>
                          <span className="gc-review-opt-text">{opt}</span>
                          {isCorrectOpt && <Check size={13} strokeWidth={3} className="gc-review-opt-icon" />}
                          {isMyAnswer && !isCorrectOpt && <X size={13} strokeWidth={3} className="gc-review-opt-icon gc-review-opt-icon--wrong" />}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Text / slider / scale */}
                {isOptionless && (
                  <div className="gc-review-text-ans">
                    <div className="gc-review-text-row">
                      <span className="gc-review-text-label">Tu respuesta</span>
                      <span className="gc-review-text-val">{item.myAnswer ?? "—"}</span>
                    </div>
                    {!isPoll && item.answer !== undefined && (
                      <div className="gc-review-text-row gc-review-text-row--correct">
                        <span className="gc-review-text-label">Respuesta correcta</span>
                        <span className="gc-review-text-val">{item.answer}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ─── Game over ───────────────────────────────────────
  if (gameState === "game_over") {
    // In team mode, find the player's team and use its rank
    const myTeam = teamResults
      ? teamResults.find(t => t.members.some(m => m.name === myName))
      : null;
    const displayRank = myTeam ? teamResults.indexOf(myTeam) + 1 : finalRank;

    const isWaiting =
      (displayRank === 1 && podiumStep < 3) ||
      (displayRank === 2 && podiumStep < 2) ||
      (displayRank >= 3 && podiumStep < 1);

    if (isWaiting) {
      return (
        <div className="gc-state gc-state--drumroll" role="status" aria-live="polite">
          <motion.div
            className="gc-state-icon-wrap gc-state-icon-wrap--light"
            animate={{ rotate: 360 }}
            transition={{ duration: 1.2, ease: "linear", repeat: Infinity }}
            aria-hidden="true"
          >
            <Loader2 size={32} />
          </motion.div>
          <h2 className="gc-state-title gc-state-title--light">¡Calculando posiciones!</h2>
          <p className="gc-state-sub gc-state-sub--light">Mira la pantalla principal...</p>
        </div>
      );
    }

    const rankConfig = {
      1: { cls: "gc-state--gold",   icon: <Trophy size={48} />, label: myTeam ? "¡Equipo campeón!" : "¡CAMPEÓN!" },
      2: { cls: "gc-state--silver", icon: <Star   size={48} />, label: myTeam ? "¡Segundo equipo!" : "¡Subcampeón!" },
      3: { cls: "gc-state--bronze", icon: <Star   size={40} />, label: myTeam ? "¡Tercer equipo!"  : "¡Tercer lugar!" },
    };
    const cfg = rankConfig[displayRank] || {
      cls: "gc-state--other",
      icon: null,
      label: displayRank <= 10 ? "¡Top 10!" : "¡Buen trabajo!",
    };

    return (
      <div className={`gc-state gc-state--gameover ${cfg.cls}`}>
        {cfg.cls === "gc-state--other" && (
          <div className="gc-bg" aria-hidden="true">
            <div className="gc-blob gc-blob-1" /><div className="gc-blob gc-blob-2" /><div className="gc-blob gc-blob-3" />
          </div>
        )}

        {myTeam && (
          <motion.div
            className="gc-team-badge"
            style={{ background: myTeam.color }}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            aria-hidden="true"
          >
            {myTeam.name[0]}
          </motion.div>
        )}

        {cfg.icon && !myTeam && (
          <motion.div
            className="gc-rank-icon"
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            aria-hidden="true"
          >
            {cfg.icon}
          </motion.div>
        )}

        <motion.p className="gc-rank-label" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }}>
          {myTeam ? `Tu equipo (${myTeam.name}) quedó en` : "Quedaste en"}
        </motion.p>
        <motion.h1
          className="gc-rank-number"
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1,   opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          #{displayRank}
        </motion.h1>
        <motion.h2
          className="gc-rank-message"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.36 }}
        >
          {cfg.label}
        </motion.h2>

        <motion.div
          className="gc-final-stats"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.42, duration: 0.36 }}
        >
          <span>Puntaje final</span>
          <strong>{resultData.totalScore} pts</strong>
          {resultData.myTime > 0 && (
            <span className="gc-reaction-time">
              Tiempo de reacción promedio: {(resultData.myTime / 1000).toFixed(2)}s
            </span>
          )}
        </motion.div>

        {reviewData.length > 0 && (
          <motion.button
            className="gc-btn-review"
            onClick={() => setShowReview(true)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.64 }}
          >
            Ver mis respuestas
          </motion.button>
        )}

        {localStorage.getItem("studentToken") && (
          <motion.button
            className="gc-btn-history"
            onClick={() => navigate("/student-history")}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.88 }}
          >
            Ver mi historial
          </motion.button>
        )}

        <motion.button
          className="gc-btn-exit"
          onClick={() => navigate("/join")}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.98 }}
          aria-label="Salir del juego"
        >
          Salir del juego
        </motion.button>
      </div>
    );
  }

  return null;
}
