const RULES = [
    { id: "not_breathing", re: /not breathing|stopped breathing|no pulse|unresponsive|hapumui|hana pumzi/i },
    { id: "unconscious",   re: /unconscious|passed out|collapsed|amezimia|hajitambui/i },
    { id: "choking",       re: /choking|can'?t breathe|anakabwa|anasonga/i },
    { id: "severe_bleed",  re: /won'?t stop bleeding|heavy bleeding|bleeding a lot|damu nyingi/i },
    { id: "snake_bite",    re: /snake ?bite|bitten by (a )?snake|nyoka/i },
  ];
  
  export function checkRedFlags(text) {
    return RULES.filter((r) => r.re.test(text)).map((r) => r.id);
  }
  
  // Verify these numbers before submission.
  export const EMERGENCY_NUMBERS = [
    { label: "Emergency", number: "999" },
    { label: "Emergency (mobile)", number: "112" },
    { label: "Kenya Red Cross", number: "1199" },
  ];