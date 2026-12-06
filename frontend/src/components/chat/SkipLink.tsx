"use client";

// PRD 10 skip link: black-box contract is `a.skip-link` /
// `a[href*=composer]`. Native fragment navigation to the natively
// focusable `#composer-input` textarea scrolls the sticky dock into view
// and moves keyboard focus with zero JavaScript (no click/focus handler).
export const SkipLink: React.FC = () => {
  return (
    <a
      data-testid="skip-link"
      className="skip-link"
      href="#composer-input"
    >
      Skip to composer
    </a>
  );
};
