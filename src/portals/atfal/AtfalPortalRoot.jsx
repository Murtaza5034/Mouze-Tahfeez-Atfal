import React from "react";
import PortalScopedErrorBoundary from "../../components/PortalScopedErrorBoundary";

/**
 * AtfalPortalRoot.jsx
 *
 * Dedicated isolated container for all Atfal portals:
 * - Atfal Parents (portalRole === "parents")
 * - Atfal Teacher (portalRole === "teacher")
 * - Atfal Admin (portalRole === "admin")
 *
 * Trapped in its own PortalScopedErrorBoundary so no Kibar bug can ever touch it,
 * and no Atfal bug can ever touch Kibar.
 */
export default function AtfalPortalRoot({
  portalRole,
  renderPortal,
  ...props
}) {
  return (
    <PortalScopedErrorBoundary portalName="Atfal Portal">
      <div className="atfal-portal-container" data-portal-section="atfal">
        {typeof renderPortal === "function" ? renderPortal(props) : null}
      </div>
    </PortalScopedErrorBoundary>
  );
}
