/* Gala mode: check-in only, for the night of the gala (Sat Dec 12, 2026).

   While on is true, everyone who signs in on the front page goes straight to gala check-in
   (checkin.html) and the hub never loads, so the night's database use is check-in alone.
   The owner page (admin.html) works as always, so people can still be let in.

   on    true = check-in only. false = the site works as it normally does.
   game  false = the gala game (gala.html) sends people to check-in too. true = the game stays open.

   The owner can still open the full hub with lead.thebiggercanvas.com/?hub
   and (with game false) the game with lead.thebiggercanvas.com/gala.html?play

   To turn it off after the gala: revert the pull request that added this file, or set on to false. */
export const GALA_MODE = { on: false, game: false };
