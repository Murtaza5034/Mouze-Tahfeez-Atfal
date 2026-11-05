import React from "react";
import PortalScopedErrorBoundary from "../../components/PortalScopedErrorBoundary";

/**
 * KibarPortalRoot.jsx
 *
 * Dedicated isolated container for all Kibar portals:
 * - Kibar Student (portalRole === "kibar-student")
 * - Kibar Teacher (portalRole === "kibar-teacher")
 * - Kibar Admin (portalRole === "kibar-admin")
 *
 * Trapped in its own PortalScopedErrorBoundary so no Atfal bug can ever touch it,
 * and no Kibar bug can ever touch Atfal.
 */
export default function KibarPortalRoot({
  portalRole,
  renderPortal,
  ...props
}) {
  return (
    <PortalScopedErrorBoundary portalName="Kibar Portal">
      <div className="kibar-portal-container" data-portal-section="kibar">
        {typeof renderPortal === "function" ? renderPortal(props) : null}
      </div>
    </PortalScopedErrorBoundary>
  );
}
