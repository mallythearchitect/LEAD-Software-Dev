/* ---------- artwork: LEAD's four colors, the ballroom, rank badges, game pictures ---------- */
var LOGO = /*__LOGO__*/'';      /* the LEAD wordmark, embedded so the page needs no other files */
var LC = {yellow:'#FAAB0B', green:'#35AD2F', orange:'#F65F0B', blue:'#2F60DB', navy:'#193069', sand:'#f3e8d2', ink:'#15213a'};
var BARS = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

/* a round table seen at an angle, with a chair in each LEAD color */
function artTable(cx, cy, rx, ry, op){
  var cols = [LC.yellow, LC.green, LC.orange, LC.blue], h = '<g opacity="' + op + '">';
  for(var i=0;i<8;i++){ var a = (i * 45 + 22) * Math.PI / 180; h += '<ellipse cx="' + (cx + (rx + 8) * Math.cos(a)).toFixed(1) + '" cy="' + (cy + (ry + 5) * Math.sin(a)).toFixed(1) + '" rx="4.2" ry="3" fill="' + cols[i % 4] + '"/>'; }
  return h + '<ellipse cx="' + cx + '" cy="' + (cy + 3) + '" rx="' + rx + '" ry="' + ry + '" fill="#0c1222"/><ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + LC.sand + '"/></g>';
}
function heroArt(){
  return '<svg class="hero-art" viewBox="0 0 360 150" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">' +
    '<defs><radialGradient id="heroGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + LC.yellow + '" stop-opacity=".4"/><stop offset="1" stop-color="' + LC.yellow + '" stop-opacity="0"/></radialGradient></defs>' +
    '<circle cx="312" cy="68" r="44" fill="url(#heroGlow)"/>' +
    '<path d="M302 44h20M312 44v8" stroke="' + LC.sand + '" stroke-width="2.4" stroke-linecap="round"/><circle cx="312" cy="54" r="3.5" fill="' + LC.sand + '"/>' +
    '<path d="M290 62q22 16 44 0M299 56q13 10 26 0" fill="none" stroke="' + LC.sand + '" stroke-width="2.2" stroke-linecap="round"/>' +
    '<g fill="' + LC.yellow + '"><circle cx="290" cy="65" r="3.2"/><circle cx="301" cy="71" r="3.2"/><circle cx="312" cy="73.5" r="3.2"/><circle cx="323" cy="71" r="3.2"/><circle cx="334" cy="65" r="3.2"/></g>' +
    artTable(286, 104, 17, 6.5, .6) + artTable(318, 128, 34, 12.5, 1) + '</svg>';
}

var RANK_COL = ['#8a98b8', LC.yellow, LC.green, LC.orange, LC.blue, LC.navy];
function rankBadge(i){
  var top = i === 5;
  return '<svg class="badge" viewBox="0 0 40 46" aria-hidden="true"><path d="M12 27l-5 17 7.5-4 3 6 5-15zM28 27l5 17-7.5-4-3 6-5-15z" fill="' + (top ? LC.yellow : LC.blue) + '"/>' +
    '<circle cx="20" cy="17" r="15" fill="' + RANK_COL[i] + '" stroke="' + (top ? LC.yellow : LC.sand) + '" stroke-width="2.5"/>' +
    (top ? '<path d="M20 7l3 6.300 6.900.900-5 4.800 1.200 6.900-6.100-3.300-6.100 3.300 1.200-6.900-5-4.800 6.900-.900z" fill="' + LC.yellow + '"/>'
         : '<text x="20" y="23" text-anchor="middle" font-family="Bricolage Grotesque,Arial,sans-serif" font-weight="800" font-size="17" fill="' + (i === 1 ? LC.ink : '#fff') + '">' + (i + 1) + '</text>') + '</svg>';
}

/* one picture per game, each on its own LEAD color */
var FACE = function(cx, cy, s, fill){ return '<circle cx="' + cx + '" cy="' + (cy - s * .34) + '" r="' + (s * .3) + '" fill="' + fill + '"/><path d="M' + (cx - s * .5) + ' ' + (cy + s * .62) + 'a' + (s * .5) + ' ' + (s * .52) + ' 0 01' + s + ' 0z" fill="' + fill + '"/>'; };
var PICS = {
  door:function(){ var h = '', cols = [LC.yellow, LC.sand, LC.orange, LC.green]; for(var i=0;i<8;i++){ var a = (i * 45) * Math.PI / 180; h += '<circle cx="' + (32 + 21 * Math.cos(a)).toFixed(1) + '" cy="' + (32 + 21 * Math.sin(a)).toFixed(1) + '" r="3.800" fill="' + cols[i % 4] + '"/>'; } return h + '<circle cx="32" cy="34" r="13" fill="' + LC.navy + '" opacity=".35"/><circle cx="32" cy="32" r="13" fill="' + LC.sand + '"/>'; },
  match:function(){ return '<rect x="12" y="17" width="23" height="31" rx="5" fill="' + LC.navy + '"/><circle cx="23.500" cy="32.500" r="6" fill="none" stroke="' + LC.sand + '" stroke-width="2.400" stroke-dasharray="0.1 4.600" stroke-linecap="round"/><rect x="29" y="14" width="23" height="31" rx="5" fill="' + LC.sand + '" stroke="' + LC.navy + '" stroke-width="1.500"/>' + FACE(40.5, 31, 11, LC.navy); },
  reveal:function(){ return '<rect x="13" y="13" width="38" height="38" rx="7" fill="' + LC.sand + '"/>' + FACE(32, 34, 17, LC.navy) + '<path d="M13 20a7 7 0 017-7h5.500v12.500H13zM38.500 13H44a7 7 0 017 7v5.500H38.500zM13 38.500h12.500V51H20a7 7 0 01-7-7zM25.500 25.500h13v13h-13z" fill="' + LC.navy + '"/>'; },
  round:function(){ var h = '', pick = {1:1, 3:1, 5:1, 7:1}; for(var i=0;i<9;i++){ var x = 16 + (i % 3) * 16, y = 16 + Math.floor(i / 3) * 16; h += pick[i] ? '<circle cx="' + x + '" cy="' + y + '" r="5.800" fill="#fff" stroke="' + LC.navy + '" stroke-width="3"/>' : '<circle cx="' + x + '" cy="' + y + '" r="5.500" fill="' + LC.navy + '" opacity=".55"/>'; } return h; }
};
var MODE_COL = {door:LC.blue, match:LC.green, reveal:LC.orange, round:LC.yellow};
function modePic(mid, cls){ return '<svg class="' + (cls || 'pic') + '" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="' + MODE_COL[mid] + '"/>' + PICS[mid]() + '</svg>'; }
var DOOR_ICON = '<svg class="door-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5.500A2.500 2.500 0 016.500 3h11A2.500 2.500 0 0120 5.500V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 3v18M2.500 21h19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="9.300" cy="12.500" r="1.100" fill="currentColor"/><circle cx="14.700" cy="12.500" r="1.100" fill="currentColor"/></svg>';
