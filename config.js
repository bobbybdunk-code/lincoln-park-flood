// Paste the web app address from backend/SETUP.md between the quotes to turn on local reports.
export const REPORTS_URL='https://script.google.com/macros/s/AKfycbzezJ2R53P_ppk-QTbw6FHngGQBmYa-TdyaboPiNIWPMhYvXsDYJ6nFXCsuTyNW-Wo7/exec';

// The newest storm or road post from Lincoln Park Police. For a new post, change title, link, posted and until. After `until`, the page links only to the department's page.
export const POLICE={page:'https://www.facebook.com/LincolnParkPoliceDepartment',title:'Storm update',link:'https://www.facebook.com/100067183575100/posts/1519821120267326/',posted:'2026-12-27T18:31-05:00',until:'2026-12-29T12:00-05:00'};

// The GoatCounter code that counts visits: the first part of its address, such as lincolnpark in lincolnpark.goatcounter.com. Leave it empty to turn counting off.
export const STATS='lpflood';

// Visits from December 26 to 28, 2026, before counting began. It's an estimate, and README, "Visit counts", shows the math. The total at the top adds it to the real count and says part is estimated.
export const VISITS_BEFORE=1900;

// Change this whenever "What's new" in the welcome box changes, so the box opens once more for everyone.
export const NEWS='2026-12-27';
