// Save inputs and Upload inputs (#174), above Your inputs on the Scenario Runner and the Spending Optimizer: the
// visitor's inputs as a file they keep (the format is inputs-file.js's), and back into the form from one. The file is made
// and read here in the browser and never sent anywhere. Loading fills the form at once and starts nothing; Undo puts the
// inputs back until the next edit, run, load or change of tier. Text comes from i18n.js (t).
window.SavedInputs = (() => {
    // A saved file is a few kilobytes; anything this big is some other file, and isn't read
    const MAX_BYTES = 1024 * 1024;

    // Every kind of input the note can name, in its order (specs/029-save-load-inputs/data-model.md). `own`: the page it
    // belongs to, for the kinds only one page has; `rows`: the rows it's about, so it's named only when a file has some;
    // `within`: a kind that covers it when a file is from the other page.
    const KINDS = {
        assetReturns: { name: () => t('inputs.file.kind.assetReturns') },
        accountSplit: { name: () => t('inputs.file.kind.accountSplit') },
        rothConversions: { name: () => t('inputs.file.kind.rothConversions') },
        moneyArriving: { name: () => t('inputs.file.kind.moneyArriving') },
        standardDeduction: { name: () => t('inputs.file.kind.standardDeduction') },
        spending: { own: 'runner', name: () => t('inputs.file.kind.spending') },
        iterations: { own: 'runner', name: () => t('inputs.file.kind.iterations') },
        ssClaim: { own: 'runner', name: () => t('inputs.file.kind.ssClaim') },
        annuities: { own: 'runner', rows: 'annuities', name: () => t('inputs.file.kind.annuities') },
        annuityCola: { own: 'runner', within: 'annuities', name: () => t('inputs.file.kind.annuityCola') },
        lifePhaseTotals: { own: 'runner', rows: 'lifePhases', name: () => t('inputs.file.kind.lifePhaseTotals') },
        ssEstimates: { own: 'optimizer', name: () => t('inputs.file.kind.ssEstimates') },
        optimizerSettings: { own: 'optimizer', name: () => t('inputs.file.kind.optimizerSettings') },
        annuityChoice: { own: 'optimizer', name: () => t('inputs.file.kind.annuityChoice') },
        lifePhaseChanges: { own: 'optimizer', rows: 'lifePhases', name: () => t('inputs.file.kind.lifePhaseChanges') },
    };
    const inOrder = (kinds) => Object.keys(KINDS).filter((kind) => kinds.includes(kind));

    // What a file from another page holds that this page has no place for
    const unusedKinds = ({ page, inputs }) => Object.keys(KINDS).filter((kind) => {
        const { own, rows, within } = KINDS[kind];
        return own === page && !within && (!rows || inputs[page][rows].length > 0);
    });

    // The names as a list in the page's language: "a, b, and c", "a, b y c"
    const listOf = (kinds) => new Intl.ListFormat(I18n.language, { type: 'conjunction' }).format(kinds.map((kind) => KINDS[kind].name()));

    // The form's controls whose click changes the inputs without an event of their own
    const ROW_BUTTONS = '.arrival-add, .arrival-remove, #annuity-add, .annuity-remove, #graduated-add, .graduated-remove, #optimize-run';

    // options:
    //   form   the page's form, holding the controls' row
    //   page   'runner' or 'optimizer'
    //   read   () => the inputs as the file has them: { shared, [page] }
    //   fill   (inputs) => the kinds the visitor's tier couldn't change; inputs without this page's part fill the shared ones
    //   keep   () => a function putting back what the page remembers beyond the file (which dates follow others, ...)
    // Returns { busy(on) }: the page says when a run or a search starts and ends, since their answers fill inputs too.
    function init({ form, page, read, fill, keep }) {
        const save = form.querySelector('#inputs-save');
        const upload = form.querySelector('#inputs-upload');
        const picker = form.querySelector('#inputs-file');
        const noteLine = form.querySelector('#inputs-file-note');
        const undoButton = form.querySelector('#inputs-undo');

        // What the note says, kept so a language switch can word it again: null, { kind: 'loaded', name, unused, locked },
        // { kind: 'undone' } or { kind: 'notInputs' | 'damaged' | 'newer', name }
        let note = null;
        let undo = null;
        let filling = false;
        let working = false;
        // A file chosen just before a run started, loaded once it ends
        let waiting = null;

        function noteText() {
            switch (note?.kind) {
                case 'loaded': return [
                    t('inputs.file.loaded', { file: note.name }),
                    note.unused.length ? t('inputs.file.otherPage', { list: listOf(note.unused) }) : '',
                    note.locked.length ? t('inputs.file.locked', { list: listOf(note.locked) }) : '',
                ].filter(Boolean).join(' ');
                case 'undone': return t('inputs.file.undone');
                case 'notInputs': return t('inputs.file.notInputs', { file: note.name });
                case 'damaged': return t('inputs.file.damaged', { file: note.name });
                case 'newer': return t('inputs.file.newer', { file: note.name });
                default: return '';
            }
        }

        function render() {
            // The file's name is the visitor's text: never markup
            noteLine.textContent = noteText();
            noteLine.classList.toggle('refused', ['notInputs', 'damaged', 'newer'].includes(note?.kind));
            undoButton.textContent = t('inputs.file.undo');
            undoButton.hidden = !undo;
        }

        function show(next, nextUndo = null) {
            note = next;
            undo = nextUndo;
            render();
        }

        // The visitor's inputs moved on: Undo would lose that, so it goes. The note about what was loaded stays.
        function movedOn() {
            if (filling || !note) return;
            show(note.kind === 'loaded' ? note : null);
        }

        // Filling fires some of the page's own events, which aren't the visitor's edits
        function whileFilling(work) {
            filling = true;
            try {
                return work();
            } finally {
                filling = false;
            }
        }

        function load(name, content) {
            const { file, error } = InputsFile.parse(content);
            if (error) return show({ kind: error, name });
            const before = read();
            const putBack = keep();
            const locked = whileFilling(() => fill(file.inputs));
            show({ kind: 'loaded', name, unused: file.page === page ? [] : unusedKinds(file), locked: inOrder(locked) }, () => {
                whileFilling(() => {
                    fill(before);
                    putBack();
                });
                show({ kind: 'undone' });
            });
        }

        async function take(chosen) {
            await Paywall.ready;
            if (chosen.size > MAX_BYTES) return show({ kind: 'notInputs', name: chosen.name });
            let content;
            try {
                content = await chosen.text();
            } catch {
                // Moved or deleted since it was chosen, or not readable
                return show({ kind: 'damaged', name: chosen.name });
            }
            if (working) waiting = chosen;
            else load(chosen.name, content);
        }

        save.addEventListener('click', async () => {
            // A Free visitor's locked inputs hold their Free values from here on
            await Paywall.ready;
            const day = DateFields.today();
            const url = URL.createObjectURL(new Blob([InputsFile.build(page, day, read())], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = InputsFile.fileName(page, day);
            link.click();
            // Once the download has the file
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
        });

        upload.addEventListener('click', () => picker.click());
        picker.addEventListener('change', () => {
            const [chosen] = picker.files;
            // Cleared, so choosing the same file again loads it again
            picker.value = '';
            if (chosen) take(chosen);
        });
        undoButton.addEventListener('click', () => {
            undo?.();
            // The button just went; keep the keyboard's place
            upload.focus();
        });

        for (const type of ['input', 'change', 'submit']) {
            form.addEventListener(type, (e) => { if (e.target !== picker) movedOn(); });
        }
        form.addEventListener('click', (e) => { if (e.target.closest(ROW_BUTTONS)) movedOn(); });
        document.addEventListener('paywall:change', movedOn);
        document.addEventListener('i18n:change', render);

        return {
            busy(on) {
                working = on;
                upload.disabled = on;
                if (on) return movedOn();
                if (!waiting) return;
                // Reading it again leaves time for a run that follows at once (Optimize's own), which it then waits for too
                const chosen = waiting;
                waiting = null;
                take(chosen);
            },
        };
    }

    return { init };
})();
