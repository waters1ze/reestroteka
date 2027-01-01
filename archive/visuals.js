(function () {
  const PATHS = {
    compass: '<circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon>',
    terminal: '<polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>',
    film: '<rect x="2" y="2" width="20" height="20" rx="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>',
    search: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>',
    settings: '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>',
    sun: '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>',
    grid: '<rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect>',
    list: '<line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line>',
    chevronRight: '<polyline points="9 18 15 12 9 6"></polyline>',
    chevronDown: '<polyline points="6 9 12 15 18 9"></polyline>',
    arrowUp: '<line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline>',
    arrowDown: '<line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 19 5 12"></polyline>',
    panelLeftClose: '<rect x="3" y="3" width="18" height="18" rx="1"></rect><line x1="9" y1="3" x2="9" y2="21"></line><polyline points="16 15 13 12 16 9"></polyline>',
    panelLeftOpen: '<rect x="3" y="3" width="18" height="18" rx="1"></rect><line x1="9" y1="3" x2="9" y2="21"></line><polyline points="13 9 16 12 13 15"></polyline>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
    logIn: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path><polyline points="10 17 15 12 10 7"></polyline><line x1="15" y1="12" x2="3" y2="12"></line>',
    logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line>',
    x: '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>',
    share: '<circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>',
    trash: '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>',
    play: '<polygon points="6 4 20 12 6 20 6 4"></polygon>',
    check: '<polyline points="20 6 9 17 4 12"></polyline>',
    clock: '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>',
    menu: '<line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line>',
    send: '<line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>',
    rotateCcw: '<polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>',
    printer: '<polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect>',
    grip: '<circle cx="9" cy="6" r="1.2"></circle><circle cx="15" cy="6" r="1.2"></circle><circle cx="9" cy="12" r="1.2"></circle><circle cx="15" cy="12" r="1.2"></circle><circle cx="9" cy="18" r="1.2"></circle><circle cx="15" cy="18" r="1.2"></circle>'
  };

  function icon(name, size) {
    const s = size || 16;
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"' +
      ' stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">' +
      (PATHS[name] || PATHS.layers) + '</svg>'
    );
  }

  function plate(groupId, code) {
    let figure = '';
    if (groupId === 'engineering') {
      figure =
        '<g stroke="var(--plate-ink)" stroke-width="1.2" fill="none">' +
        '<rect x="52" y="42" width="128" height="116"/>' +
        '<line x1="52" y1="100" x2="180" y2="100"/>' +
        '<line x1="116" y1="42" x2="116" y2="158"/>' +
        '<circle cx="116" cy="100" r="36"/>' +
        '<line x1="180" y1="100" x2="348" y2="100"/>' +
        '<path d="M236 100 L264 62 L292 138 L320 62 L348 100"/>' +
        '</g>' +
        '<circle cx="116" cy="100" r="5" fill="var(--plate-accent)"/>' +
        '<circle cx="292" cy="138" r="4" fill="var(--plate-accent)"/>';
    } else if (groupId === 'it') {
      figure =
        '<g stroke="var(--plate-ink)" stroke-width="1.2" fill="none">' +
        '<rect x="58" y="46" width="84" height="52"/>' +
        '<rect x="172" y="76" width="84" height="52"/>' +
        '<rect x="286" y="106" width="60" height="52"/>' +
        '<line x1="142" y1="72" x2="172" y2="102"/>' +
        '<line x1="256" y1="102" x2="286" y2="132"/>' +
        '<line x1="58" y1="142" x2="220" y2="142" stroke-dasharray="3 4"/>' +
        '</g>' +
        '<rect x="70" y="60" width="38" height="4" fill="var(--plate-accent)"/>' +
        '<rect x="184" y="90" width="24" height="4" fill="var(--plate-ink)" opacity="0.5"/>' +
        '<rect x="298" y="120" width="16" height="4" fill="var(--plate-accent)"/>';
    } else if (groupId === 'research') {
      figure =
        '<g stroke="var(--plate-ink)" stroke-width="1.2" fill="none">' +
        '<line x1="56" y1="148" x2="344" y2="148"/>' +
        '<line x1="56" y1="44" x2="56" y2="148"/>' +
        '<path d="M56 132 C108 126, 134 78, 190 88 S274 56, 344 50"/>' +
        '<line x1="190" y1="88" x2="190" y2="148" stroke-dasharray="3 4"/>' +
        '<line x1="292" y1="58" x2="292" y2="148" stroke-dasharray="3 4"/>' +
        '</g>' +
        '<circle cx="190" cy="88" r="4.5" fill="var(--plate-accent)"/>' +
        '<circle cx="292" cy="58" r="4.5" fill="var(--plate-accent)"/>';
    } else if (groupId === 'media') {
      figure =
        '<g stroke="var(--plate-ink)" stroke-width="1.2" fill="none">' +
        '<rect x="64" y="38" width="272" height="124"/>' +
        '<line x1="154" y1="38" x2="154" y2="162"/>' +
        '<line x1="246" y1="38" x2="246" y2="162"/>' +
        '<line x1="64" y1="100" x2="336" y2="100"/>' +
        '<circle cx="200" cy="100" r="34"/>' +
        '</g>' +
        '<polygon points="193,88 193,112 213,100" fill="var(--plate-accent)"/>';
    } else {
      figure =
        '<g stroke="var(--plate-ink)" stroke-width="1.2" fill="none">' +
        '<rect x="76" y="44" width="110" height="110"/>' +
        '<rect x="148" y="64" width="110" height="90"/>' +
        '<rect x="220" y="84" width="104" height="70"/>' +
        '</g>' +
        '<line x1="76" y1="166" x2="324" y2="166" stroke="var(--plate-accent)" stroke-width="1.8"/>';
    }
    const safeCode = String(code || '').replace(/[<>&"']/g, '');
    return (
      '<svg viewBox="0 0 400 200" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" class="plate-svg" aria-hidden="true">' +
      '<rect width="400" height="200" fill="var(--plate-bg)"/>' +
      '<g stroke="var(--plate-grid)" stroke-width="1">' +
      '<line x1="0" y1="50" x2="400" y2="50"/><line x1="0" y1="100" x2="400" y2="100"/><line x1="0" y1="150" x2="400" y2="150"/>' +
      '<line x1="100" y1="0" x2="100" y2="200"/><line x1="200" y1="0" x2="200" y2="200"/><line x1="300" y1="0" x2="300" y2="200"/>' +
      '</g>' + figure +
      '<text x="20" y="26" fill="var(--plate-muted)" font-family="IBM Plex Mono, monospace" font-size="10" letter-spacing="1.2">№ ' + safeCode + '</text>' +
      '</svg>'
    );
  }

  window.ArchiveVisuals = { icon: icon, plate: plate };
})();
