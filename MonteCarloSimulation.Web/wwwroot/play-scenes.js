// Play the game's still scenes (#190), drawn as plain SVG after the mockups in specs/036-play-the-game/mockups. Here:
// the bank's outside, where the game starts - the car parked, its driver walking to the door of e-Virtuant. Colours are
// the --play-* tokens (styles.css), so the scene follows light and dark. The only words are the bank's name, which
// isn't translated, and the word under its roof.
window.PlayScenes = (() => {
    const SVG_NS = 'http://www.w3.org/2000/svg';

    // An SVG element; text is only ever set as text, never parsed
    function svg(name, attributes = {}, ...children) {
        const node = document.createElementNS(SVG_NS, name);
        Object.entries(attributes).forEach(([key, value]) => { if (value !== undefined && value !== null) node.setAttribute(key, value); });
        children.forEach((child) => node.append(child));
        return node;
    }

    const rect = (cls, x, y, width, height, rx) => svg('rect', { class: cls, x, y, width, height, rx });
    const path = (cls, d) => svg('path', { class: cls, d });
    const circle = (cls, cx, cy, r) => svg('circle', { class: cls, cx, cy, r });

    function column(x) {
        return [rect('play-column', x, 212, 36, 228), rect('play-trim', x - 5, 204, 46, 10), rect('play-trim', x - 5, 432, 46, 10)];
    }

    function car() {
        return svg('g', { class: 'play-car', transform: 'translate(70 452) scale(1.7)' },
            path('play-car-body', 'M4 40 Q4 30 16 28 L34 12 Q38 6 48 6 L88 6 Q98 6 104 12 L120 26 Q136 28 138 38 L138 46 Q138 50 134 50 L8 50 Q4 50 4 46 Z'),
            path('play-glass', 'M40 26 L50 12 L70 12 L70 26 Z M76 12 L96 12 L110 26 L76 26 Z'),
            rect('play-lamp', 131, 32, 6, 6, 1),
            circle('play-dark', 36, 50, 12), circle('play-trim', 36, 50, 5),
            circle('play-dark', 108, 50, 12), circle('play-trim', 108, 50, 5));
    }

    // The driver, mid-stride, a briefcase in hand
    function walker() {
        return svg('g', { class: 'play-walker' },
            svg('ellipse', { class: 'play-shadow', cx: 560, cy: 560, rx: 40, ry: 6 }),
            path('play-leg', 'M558 486 L534 552'), path('play-leg', 'M558 486 L584 550'),
            path('play-shoe', 'M524 556 H546 M576 554 H598'),
            path('play-arm', 'M556 424 L534 470'),
            rect('play-coat', 538, 412, 40, 80, 14),
            path('play-arm', 'M562 426 L586 466'),
            circle('play-skin', 588, 470, 7),
            rect('play-case', 580, 474, 30, 24, 2),
            circle('play-skin', 560, 388, 22),
            path('play-hair', 'M538 388 A22 22 0 0 1 582 388 L582 382 Q560 370 538 382 Z'),
            circle('play-dark', 571, 388, 2.5));
    }

    // Draws the bank's outside into the given <svg viewBox="0 0 1280 600">
    function bank(root) {
        root.textContent = '';
        root.append(
            rect('play-sky', 0, 0, 1280, 600),
            circle('play-sun', 180, 90, 36),
            path('play-far-hills', 'M0 470 L0 400 Q140 340 300 392 Q440 436 600 384 Q660 366 700 380 L700 470 Z'),
            rect('play-pavement', 0, 470, 1280, 130),
            rect('play-grass', 0, 462, 690, 14),
            path('play-bay', 'M60 600 L90 500 M330 600 L330 500'),
            path('play-path', 'M330 545 L900 545 L985 470 L915 470 L860 520 L330 520 Z'),

            rect('play-trunk', 500, 380, 12, 90), circle('play-tree', 506, 350, 46),
            rect('play-trunk', 606, 400, 10, 70), circle('play-tree play-tree-light', 611, 378, 34),

            rect('play-wall', 700, 150, 500, 320),
            path('play-roof', 'M680 150 L950 56 L1220 150 Z'),
            rect('play-dark', 690, 150, 520, 56),
            svg('text', { class: 'play-bank-name', x: 950, y: 192, 'text-anchor': 'middle' }, 'e-Virtuant'),
            svg('text', { class: 'play-bank-word', x: 950, y: 122, 'text-anchor': 'middle' }, t('play.bank.sign')),
            rect('play-window', 786, 250, 44, 90, 3), rect('play-window', 1074, 250, 44, 90, 3),
            ...column(738), ...column(838), ...column(1026), ...column(1126),
            rect('play-dark', 905, 290, 90, 150, 3),
            path('play-door-gap', 'M950 290 V440'),
            rect('play-trim', 938, 360, 4, 22, 2), rect('play-trim', 958, 360, 4, 22, 2),
            rect('play-step-stone', 690, 440, 520, 15), rect('play-step-stone', 670, 455, 560, 15),

            car(),
            path('play-footsteps', 'M330 566 L440 566 M470 566 L500 566'),
            walker());
    }

    return { bank, svg };
})();
