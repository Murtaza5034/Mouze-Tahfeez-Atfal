import React from "react";

/**
 * PortalScopedErrorBoundary.jsx
 *
 * Traps any runtime error within the specific portal scope (Atfal or Kibar),
 * ensuring a bug or crash in one portal never crashes the whole app or affects the other portal.
 */
export default class PortalScopedErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    const portalName = this.props.portalName || "Portal";
    console.error(`[PortalScopedErrorBoundary - ${portalName}] Caught error:`, error, errorInfo);
    if (typeof this.props.onError === "function") {
      try {
        this.props.onError(error, errorInfo);
      } catch (_) {}
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (typeof this.props.onReset === "function") {
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      const portalName = this.props.portalName || "Portal";
      const isKibar = portalName.toLowerCase().includes("kibar");

      return (
        <div
          role="alert"
          style={{
            minHeight: "60vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          }}
        >
          <div
            style={{
              maxWidth: "520px",
              width: "100%",
              backgroundColor: "#ffffff",
              border: `1px solid ${isKibar ? "#d8b4fe" : "#fed7aa"}`,
              borderRadius: "16px",
              boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.08)",
              padding: "32px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                backgroundColor: isKibar ? "#f3e8ff" : "#fff7ed",
                color: isKibar ? "#9333ea" : "#ea580c",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
                marginBottom: "16px",
              }}
            >
              ⚠️
            </div>

            <h3
              style={{
                fontSize: "1.25rem",
                fontWeight: 700,
                color: "#1f2937",
                marginBottom: "8px",
              }}
            >
              {portalName} Encountered an Issue
            </h3>

            <p
              style={{
                fontSize: "0.95rem",
                color: "#4b5563",
                lineHeight: "1.5",
                marginBottom: "20px",
              }}
            >
              An isolated error occurred in this view. Your saved records and user data remain safe and intact.
            </p>

            {this.state.error?.message && (
              <div
                style={{
                  padding: "10px 14px",
                  backgroundColor: "#f9fafb",
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  fontSize: "0.82rem",
                  color: "#6b7280",
                  textAlign: "left",
                  fontFamily: "monospace",
                  marginBottom: "24px",
                  overflowX: "auto",
                  maxHeight: "120px",
                }}
              >
                {this.state.error.message}
              </div>
            )}

            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <button
                type="button"
                onClick={this.handleReset}
                style={{
                  padding: "10px 22px",
                  borderRadius: "10px",
                  backgroundColor: isKibar ? "#7e22ce" : "#d97706",
                  color: "#ffffff",
                  fontWeight: 600,
                  fontSize: "0.9rem",
                  border: "none",
                  cursor: "pointer",
                  transition: "opacity 0.15s ease",
                }}
                onMouseOver={(e) => (e.currentTarget.style.opacity = "0.9")}
                onMouseOut={(e) => (e.currentTarget.style.opacity = "1")}
              >
                Reload {portalName}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
