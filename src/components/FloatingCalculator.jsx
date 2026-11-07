import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Calculator,
  X,
  Minus,
  Plus,
  Copy,
  Check,
  RotateCcw,
  Delete,
  EyeOff,
  Maximize2
} from "lucide-react";
import "./FloatingCalculator.css";

/**
 * Safe, robust mathematical expression evaluator.
 * Pre-validates allowed characters (digits, spaces, decimals, +, -, *, /, %, (, ))
 * to ensure 100% safety with zero security risks, and uses native JS math engine
 * for accurate operator precedence, unary signs, parentheses, and floating point rounding.
 */
function safeEvaluate(expr) {
  if (!expr || typeof expr !== "string") return 0;
  let sanitized = expr
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/=/g, "")
    .trim();

  // Strip trailing operators if expression ended prematurely (e.g. "5 + ")
  sanitized = sanitized.replace(/[+\-*/%]+$/, "").trim();
  if (!sanitized) return 0;

  // Strict whitelist check: only digits, spaces, decimals, +, -, *, /, %, (, )
  if (!/^[\d\s+\-*/%().]+$/.test(sanitized)) {
    return "Error";
  }

  // Handle percentages like 50% -> (50/100)
  const prepared = sanitized.replace(/(\d+(\.\d+)?)%/g, "($1/100)");

  try {
    const fn = new Function(`"use strict"; return (${prepared})`);
    const val = fn();
    if (val === undefined || val === null || isNaN(val) || !isFinite(val)) {
      if (!isFinite(val)) return "Cannot divide by 0";
      return "Error";
    }
    // Round to 8 decimal places max to eliminate IEEE-754 precision issues
    return Math.round((val + Number.EPSILON) * 1e8) / 1e8;
  } catch (err) {
    return "Error";
  }
}

export default function FloatingCalculator() {
  // Window open and hidden states
  const [isOpen, setIsOpen] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [copied, setCopied] = useState(false);

  // Calculation state
  const [display, setDisplay] = useState("0");
  const [formula, setFormula] = useState("");
  const [isResultState, setIsResultState] = useState(false);
  const [waitingForOperand, setWaitingForOperand] = useState(false);

  // Zoom scale state for phone/mobile zoom in/out (+ and -)
  const [zoomLevel, setZoomLevel] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_calc_zoom");
      if (saved) {
        const num = parseInt(saved, 10);
        if (num >= 65 && num <= 160) return num;
      }
    } catch (_) {}
    return 100;
  });

  // Dynamic card size for desktop mouse drag resizing
  const [cardSize, setCardSize] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_calc_size");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          typeof parsed?.width === "number" &&
          typeof parsed?.height === "number" &&
          parsed.width >= 260 &&
          parsed.height >= 380
        ) {
          return parsed;
        }
      }
    } catch (_) {}
    return { width: 326, height: 500 };
  });

  // Helper to compute exact center coordinates on any screen size
  const getCenterCoords = useCallback(() => {
    if (typeof window === "undefined") return { x: 30, y: 80 };
    const modalW = Math.min(cardSize.width, window.innerWidth - 20);
    const modalH = Math.min(cardSize.height, window.innerHeight - 30);
    const cx = Math.max(10, Math.round((window.innerWidth - modalW) / 2));
    const cy = Math.max(15, Math.round((window.innerHeight - modalH) / 2));
    return { x: cx, y: cy };
  }, [cardSize.width, cardSize.height]);

  // Modal position (starts centered by default)
  const [modalPos, setModalPos] = useState(() => getCenterCoords());

  // Floating trigger button position
  const [iconPos, setIconPos] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_calc_icon_pos");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === "number" && typeof parsed?.y === "number") {
          return parsed;
        }
      }
    } catch (_) {}
    return {
      x: typeof window !== "undefined" ? Math.max(16, window.innerWidth - 76) : 280,
      y: typeof window !== "undefined" ? Math.max(80, window.innerHeight - 180) : 460
    };
  });

  // Dragging detection refs
  const iconWasDraggedRef = useRef(false);
  const iconDragStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0, active: false });

  const modalDragRef = useRef({
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    isDragging: false
  });

  const resizeDragRef = useRef({
    startX: 0,
    startY: 0,
    startW: 0,
    startH: 0,
    isResizing: false
  });

  // Haptic feedback
  const triggerHaptic = () => {
    try {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(8);
      }
    } catch (_) {}
  };

  // Centering action
  const openAtCenter = useCallback(() => {
    setModalPos(getCenterCoords());
    setIsOpen(true);
  }, [getCenterCoords]);

  // Zoom In / Out Handlers (for phone/mobile or quick scaling)
  const handleZoomIn = (e) => {
    e.stopPropagation();
    triggerHaptic();
    setZoomLevel((prev) => {
      const next = Math.min(150, prev + 10);
      try {
        localStorage.setItem("mauze_calc_zoom", String(next));
      } catch (_) {}
      return next;
    });
  };

  const handleZoomOut = (e) => {
    e.stopPropagation();
    triggerHaptic();
    setZoomLevel((prev) => {
      const next = Math.max(65, prev - 10);
      try {
        localStorage.setItem("mauze_calc_zoom", String(next));
      } catch (_) {}
      return next;
    });
  };

  const handleResetZoom = (e) => {
    e.stopPropagation();
    triggerHaptic();
    setZoomLevel(100);
    try {
      localStorage.setItem("mauze_calc_zoom", "100");
    } catch (_) {}
  };

  // Keep positions bounded inside screen on resize
  useEffect(() => {
    const handleResize = () => {
      setIconPos((prev) => ({
        x: Math.max(10, Math.min(window.innerWidth - 72, prev.x)),
        y: Math.max(10, Math.min(window.innerHeight - 72, prev.y))
      }));
      setModalPos((prev) => {
        const modalW = Math.min(cardSize.width, window.innerWidth - 20);
        const modalH = Math.min(cardSize.height, window.innerHeight - 30);
        return {
          x: Math.max(8, Math.min(window.innerWidth - modalW - 8, prev.x)),
          y: Math.max(8, Math.min(window.innerHeight - modalH - 8, prev.y))
        };
      });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [cardSize.width, cardSize.height]);

  // Keyboard shortcut listener when calculator is open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.isContentEditable
      ) {
        return;
      }

      if (e.key >= "0" && e.key <= "9") {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === ".") {
        e.preventDefault();
        handleDecimal();
      } else if (e.key === "+") {
        e.preventDefault();
        handleOperator("+");
      } else if (e.key === "-") {
        e.preventDefault();
        handleOperator("−");
      } else if (e.key === "*") {
        e.preventDefault();
        handleOperator("×");
      } else if (e.key === "/") {
        e.preventDefault();
        handleOperator("÷");
      } else if (e.key === "Enter" || e.key === "=") {
        e.preventDefault();
        handleEquals();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setIsOpen(false);
      } else if (e.key.toLowerCase() === "c") {
        e.preventDefault();
        handleClearAll();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, display, formula, isResultState, waitingForOperand]);

  // ----------------- DRAG FOR FLOATING TRIGGER -----------------
  const handleTriggerPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    iconWasDraggedRef.current = false;
    iconDragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: iconPos.x,
      origY: iconPos.y,
      active: true
    };

    const handlePointerMove = (moveEv) => {
      if (!iconDragStartRef.current.active) return;
      const dx = moveEv.clientX - iconDragStartRef.current.x;
      const dy = moveEv.clientY - iconDragStartRef.current.y;

      if (!iconWasDraggedRef.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        iconWasDraggedRef.current = true;
      }

      if (iconWasDraggedRef.current) {
        const maxX = Math.max(10, window.innerWidth - 68);
        const maxY = Math.max(10, window.innerHeight - 68);
        setIconPos({
          x: Math.max(8, Math.min(maxX, iconDragStartRef.current.origX + dx)),
          y: Math.max(8, Math.min(maxY, iconDragStartRef.current.origY + dy))
        });
      }
    };

    const handlePointerUp = () => {
      iconDragStartRef.current.active = false;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);

      if (iconWasDraggedRef.current) {
        try {
          localStorage.setItem("mauze_calc_icon_pos", JSON.stringify(iconPos));
        } catch (_) {}
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
  };

  // Pure click handler on floating button: 100% reliable
  const handleTriggerClick = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (iconWasDraggedRef.current) {
      iconWasDraggedRef.current = false;
      return;
    }

    triggerHaptic();
    if (isOpen) {
      setIsOpen(false);
    } else {
      openAtCenter();
    }
  };

  // ----------------- DRAG FOR MODAL WINDOW (HEADER) -----------------
  const handleModalHeaderPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest("button") || e.target.closest(".calc-header-zoom-controls")) return;

    modalDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: modalPos.x,
      origY: modalPos.y,
      isDragging: true
    };

    const handleWindowMove = (ev) => {
      if (!modalDragRef.current.isDragging) return;
      const dx = ev.clientX - modalDragRef.current.startX;
      const dy = ev.clientY - modalDragRef.current.startY;
      const modalW = Math.min(cardSize.width, window.innerWidth - 20);
      const modalH = Math.min(cardSize.height, window.innerHeight - 30);
      const maxX = Math.max(8, window.innerWidth - modalW - 8);
      const maxY = Math.max(8, window.innerHeight - modalH - 8);

      setModalPos({
        x: Math.max(8, Math.min(maxX, modalDragRef.current.origX + dx)),
        y: Math.max(8, Math.min(maxY, modalDragRef.current.origY + dy))
      });
    };

    const handleWindowUp = () => {
      modalDragRef.current.isDragging = false;
      window.removeEventListener("pointermove", handleWindowMove);
      window.removeEventListener("pointerup", handleWindowUp);
      window.removeEventListener("pointercancel", handleWindowUp);
    };

    window.addEventListener("pointermove", handleWindowMove, { passive: false });
    window.addEventListener("pointerup", handleWindowUp);
    window.addEventListener("pointercancel", handleWindowUp);
  };

  // ----------------- DYNAMIC MOUSE DRAG RESIZE (DESKTOP) -----------------
  const handleResizePointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();

    resizeDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startW: cardSize.width,
      startH: cardSize.height,
      isResizing: true
    };

    const handleWindowResizeMove = (ev) => {
      if (!resizeDragRef.current.isResizing) return;
      const dx = ev.clientX - resizeDragRef.current.startX;
      const dy = ev.clientY - resizeDragRef.current.startY;

      const newW = Math.max(
        260,
        Math.min(window.innerWidth - modalPos.x - 10, resizeDragRef.current.startW + dx)
      );
      const newH = Math.max(
        380,
        Math.min(window.innerHeight - modalPos.y - 10, resizeDragRef.current.startH + dy)
      );

      setCardSize({ width: Math.round(newW), height: Math.round(newH) });
    };

    const handleWindowResizeUp = () => {
      resizeDragRef.current.isResizing = false;
      window.removeEventListener("pointermove", handleWindowResizeMove);
      window.removeEventListener("pointerup", handleWindowResizeUp);
      window.removeEventListener("pointercancel", handleWindowResizeUp);

      try {
        localStorage.setItem("mauze_calc_size", JSON.stringify(cardSize));
      } catch (_) {}
    };

    window.addEventListener("pointermove", handleWindowResizeMove, { passive: false });
    window.addEventListener("pointerup", handleWindowResizeUp);
    window.addEventListener("pointercancel", handleWindowResizeUp);
  };

  // ----------------- CALCULATOR KEY ENGINE (BLAZING FAST & ERROR FREE) -----------------
  const handleDigit = (digit) => {
    triggerHaptic();

    if (isResultState) {
      setDisplay(String(digit));
      setFormula("");
      setIsResultState(false);
      setWaitingForOperand(false);
      return;
    }

    if (waitingForOperand) {
      setDisplay(String(digit));
      setWaitingForOperand(false);
      return;
    }

    setDisplay((prev) => {
      if (prev === "0" || prev === "Error" || prev === "Cannot divide by 0") {
        return String(digit);
      }
      if (prev.length >= 14) return prev;
      return prev + digit;
    });
  };

  const handleDecimal = () => {
    triggerHaptic();

    if (isResultState || waitingForOperand) {
      setDisplay("0.");
      if (isResultState) setFormula("");
      setIsResultState(false);
      setWaitingForOperand(false);
      return;
    }

    if (display.includes(".")) return;
    setDisplay((prev) => prev + ".");
  };

  const handleOperator = (op) => {
    triggerHaptic();

    if (display === "Error" || display === "Cannot divide by 0") {
      handleClearAll();
      return;
    }

    // If coming right after "=" was pressed, start chain from the previous result
    if (isResultState) {
      setFormula(`${display} ${op}`);
      setWaitingForOperand(true);
      setIsResultState(false);
      return;
    }

    // If user clicked operator right after another operator, swap the operator smoothly
    if (waitingForOperand) {
      setFormula((prev) => prev.replace(/[+\-×÷/*%]\s*$/, `${op}`));
      return;
    }

    // If there is already an expression in formula, compute intermediate total
    // (desk calculator standard: e.g. "2 + 4" followed by "÷" computes 6, then stages "6 ÷")
    if (formula) {
      const fullExpr = `${formula} ${display}`;
      const intermediate = safeEvaluate(fullExpr);
      if (typeof intermediate === "number") {
        setDisplay(String(intermediate));
        setFormula(`${intermediate} ${op}`);
        setWaitingForOperand(true);
        return;
      }
    }

    // First operator in the sequence
    setFormula(`${display} ${op}`);
    setWaitingForOperand(true);
  };

  const handleEquals = () => {
    triggerHaptic();
    if (!formula && !isResultState) return;

    try {
      const fullExpr = `${formula} ${display}`.trim();
      const res = safeEvaluate(fullExpr);

      if (typeof res === "number") {
        setDisplay(String(res));
        setFormula(`${fullExpr} =`);
        setIsResultState(true);
        setWaitingForOperand(false);
      } else {
        setDisplay(res);
        setFormula("");
        setIsResultState(true);
      }
    } catch (_) {
      setDisplay("Error");
      setFormula("");
      setIsResultState(true);
    }
  };

  const handleBackspace = () => {
    triggerHaptic();
    if (isResultState || waitingForOperand) {
      handleClearAll();
      return;
    }
    setDisplay((prev) => {
      if (prev.length <= 1 || prev === "Error") return "0";
      return prev.slice(0, -1);
    });
  };

  const handleClearAll = () => {
    triggerHaptic();
    setDisplay("0");
    setFormula("");
    setIsResultState(false);
    setWaitingForOperand(false);
  };

  const handleClearEntry = () => {
    triggerHaptic();
    setDisplay("0");
  };

  const handlePlusMinus = () => {
    triggerHaptic();
    if (display === "0" || display === "Error") return;
    setDisplay((prev) => (prev.startsWith("-") ? prev.slice(1) : "-" + prev));
  };

  const handlePercent = () => {
    triggerHaptic();
    try {
      const val = parseFloat(display);
      if (!isNaN(val)) {
        const res = Math.round((val / 100 + Number.EPSILON) * 1e8) / 1e8;
        setDisplay(String(res));
      }
    } catch (_) {}
  };

  const handleQuickAdjust = (amount) => {
    triggerHaptic();
    try {
      const current = parseFloat(display) || 0;
      const next = Math.max(0, Math.round((current + amount) * 10) / 10);
      setDisplay(String(next));
      setIsResultState(false);
      setWaitingForOperand(false);
    } catch (_) {}
  };

  const handleSetBenchmark = (val) => {
    triggerHaptic();
    setDisplay(String(val));
    setIsResultState(false);
    setWaitingForOperand(false);
  };

  const handleCopyResult = async () => {
    triggerHaptic();
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(display);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }
    } catch (_) {}
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      {/* ── DOCKED RESTORE BUTTON (When User Chose to Hide the Icon) ── */}
      {isHidden && (
        <button
          type="button"
          className="calc-docked-pill atfal-no-flip"
          onClick={() => {
            triggerHaptic();
            setIsHidden(false);
            openAtCenter();
          }}
          title="Show Tahfeez Calculator"
        >
          <Calculator size={14} />
          <span>Tahfeez Calc</span>
        </button>
      )}

      {/* ── 1. MOVEABLE FLOATING TRIGGER BADGE ── */}
      {!isHidden && (
        <button
          type="button"
          className={`calc-floating-trigger atfal-no-flip ${isOpen ? "active" : ""}`}
          style={{
            left: `${iconPos.x}px`,
            top: `${iconPos.y}px`
          }}
          onPointerDown={handleTriggerPointerDown}
          onClick={handleTriggerClick}
          title="Tahfeez Score Calculator (Click to open, drag to move)"
        >
          <div className="calc-floating-inner">
            <Calculator size={22} className="calc-pulse-icon" />
            <span className="calc-floating-label">Calc</span>
          </div>
        </button>
      )}

      {/* ── 2. MOVEABLE & RESIZABLE CALCULATOR WINDOW ── */}
      {isOpen && (
        <div
          className="calc-window-card atfal-no-flip"
          style={{
            left: `${modalPos.x}px`,
            top: `${modalPos.y}px`,
            width: `${cardSize.width}px`,
            height: `${cardSize.height}px`,
            transform: zoomLevel !== 100 ? `scale(${zoomLevel / 100})` : "none",
            transformOrigin: "center center"
          }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Draggable Header */}
          <div
            className="calc-window-header"
            onPointerDown={handleModalHeaderPointerDown}
            title="Drag anywhere on header to move"
          >
            <div className="calc-header-title">
              <span className="calc-header-icon-wrap">
                <Calculator size={15} />
              </span>
              <div className="calc-header-text">
                <strong>Tahfeez Calculator</strong>
                <span className="calc-drag-hint">Move anywhere • Draggable</span>
              </div>
            </div>

            {/* Mobile / Phone Zoom Controls (+ and - to make big and small) */}
            <div className="calc-header-zoom-controls">
              <button
                type="button"
                className="calc-zoom-btn"
                onClick={handleZoomOut}
                title="Make calculator smaller (Zoom Out)"
              >
                <Minus size={11} />
              </button>
              <button
                type="button"
                className="calc-zoom-badge"
                onClick={handleResetZoom}
                title="Click to reset zoom to 100%"
              >
                {zoomLevel}%
              </button>
              <button
                type="button"
                className="calc-zoom-btn"
                onClick={handleZoomIn}
                title="Make calculator bigger (Zoom In)"
              >
                <Plus size={11} />
              </button>
            </div>

            <div className="calc-header-actions">
              {/* Center on Screen button */}
              <button
                type="button"
                className="calc-header-btn"
                onClick={() => {
                  triggerHaptic();
                  openAtCenter();
                }}
                title="Center calculator on screen"
              >
                <Maximize2 size={12} />
              </button>

              {/* Minimize button */}
              <button
                type="button"
                className="calc-header-btn"
                onClick={() => {
                  triggerHaptic();
                  setIsOpen(false);
                }}
                title="Minimize calculator"
              >
                <Minus size={14} />
              </button>

              {/* Close button */}
              <button
                type="button"
                className="calc-header-btn close"
                onClick={() => {
                  triggerHaptic();
                  setIsOpen(false);
                }}
                title="Close calculator"
              >
                <X size={14} />
              </button>

              {/* Hide floating button */}
              <button
                type="button"
                className="calc-header-btn hide"
                onClick={() => {
                  triggerHaptic();
                  setIsHidden(true);
                  setIsOpen(false);
                }}
                title="Hide calculator icon"
              >
                <EyeOff size={12} />
              </button>
            </div>
          </div>

          {/* Quick Score Adjustment Presets Bar */}
          <div className="calc-preset-bar">
            <span className="calc-preset-label">Score Presets:</span>
            <div className="calc-preset-buttons">
              <button
                type="button"
                onClick={() => handleQuickAdjust(0.5)}
                title="Add 0.5"
              >
                +0.5
              </button>
              <button
                type="button"
                onClick={() => handleQuickAdjust(1)}
                title="Add 1"
              >
                +1
              </button>
              <button
                type="button"
                onClick={() => handleQuickAdjust(-0.5)}
                title="Subtract 0.5"
              >
                −0.5
              </button>
              <button
                type="button"
                onClick={() => handleQuickAdjust(-1)}
                title="Subtract 1"
              >
                −1
              </button>
              <span className="calc-preset-divider" />
              <button
                type="button"
                className="gold"
                onClick={() => handleSetBenchmark(30)}
                title="Max 30 (Murajah/Juz Hali)"
              >
                30
              </button>
              <button
                type="button"
                className="gold"
                onClick={() => handleSetBenchmark(20)}
                title="Max 20 (Takhteet/Jadeed)"
              >
                20
              </button>
              <button
                type="button"
                className="gold"
                onClick={() => handleSetBenchmark(100)}
                title="Max 100 (Total)"
              >
                100
              </button>
            </div>
          </div>

          {/* Digital LED Display Screen */}
          <div className="calc-display-zone">
            <div className="calc-formula-tape">{formula || " "}</div>
            <div className="calc-primary-row">
              <span
                className={`calc-primary-display ${
                  display.length > 9 ? "small" : ""
                }`}
              >
                {display}
              </span>
              <button
                type="button"
                className={`calc-copy-btn ${copied ? "copied" : ""}`}
                onClick={handleCopyResult}
                title="Copy score to clipboard"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>

          {/* Keypad Grid */}
          <div className="calc-keypad-grid">
            {/* Row 1 */}
            <button
              type="button"
              className="calc-key special clear"
              onClick={handleClearAll}
              title="All Clear"
            >
              AC
            </button>
            <button
              type="button"
              className="calc-key special"
              onClick={handleClearEntry}
              title="Clear Entry"
            >
              C
            </button>
            <button
              type="button"
              className="calc-key special"
              onClick={handlePercent}
              title="Percent"
            >
              %
            </button>
            <button
              type="button"
              className="calc-key special backspace"
              onClick={handleBackspace}
              title="Backspace"
            >
              <Delete size={16} />
            </button>
            <button
              type="button"
              className="calc-key operator"
              onClick={() => handleOperator("÷")}
              title="Divide"
            >
              ÷
            </button>

            {/* Row 2 */}
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("7")}
            >
              7
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("8")}
            >
              8
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("9")}
            >
              9
            </button>
            <button
              type="button"
              className="calc-key operator"
              onClick={() => handleOperator("×")}
              title="Multiply"
            >
              ×
            </button>
            <button
              type="button"
              className="calc-key special"
              onClick={handlePlusMinus}
              title="Toggle Positive/Negative"
            >
              ±
            </button>

            {/* Row 3 */}
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("4")}
            >
              4
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("5")}
            >
              5
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("6")}
            >
              6
            </button>
            <button
              type="button"
              className="calc-key operator"
              onClick={() => handleOperator("−")}
              title="Subtract"
            >
              −
            </button>
            <button
              type="button"
              className="calc-key util"
              onClick={() => handleOperator("(")}
              title="Open Parenthesis"
            >
              (
            </button>

            {/* Row 4 */}
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("1")}
            >
              1
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("2")}
            >
              2
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={() => handleDigit("3")}
            >
              3
            </button>
            <button
              type="button"
              className="calc-key operator"
              onClick={() => handleOperator("+")}
              title="Add"
            >
              +
            </button>
            <button
              type="button"
              className="calc-key util"
              onClick={() => handleOperator(")")}
              title="Close Parenthesis"
            >
              )
            </button>

            {/* Row 5 */}
            <button
              type="button"
              className="calc-key number zero"
              onClick={() => handleDigit("0")}
            >
              0
            </button>
            <button
              type="button"
              className="calc-key number"
              onClick={handleDecimal}
            >
              .
            </button>
            <button
              type="button"
              className="calc-key equals"
              onClick={handleEquals}
              title="Calculate"
            >
              =
            </button>
          </div>

          {/* Desktop Mouse Drag Resize Handle (Bottom-Right Grip) */}
          <div
            className="calc-resize-grip"
            onPointerDown={handleResizePointerDown}
            title="Drag with mouse to resize calculator to any size"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M10 2L2 10M10 6L6 10M10 10L10 10.01"
                stroke="#c5a059"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
