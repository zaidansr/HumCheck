// Presentation copy only, in the isolated capture tab.
function tidyScreen() {
    const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (nodes.nextNode()) {
        const node = nodes.currentNode;
        if (!node.data.includes("/") || node.parentElement.closest("script,style,svg")) continue;
        node.data = node.data
            .replace("barcode/QR tag", "machine tag")
            .replace("bangs/voice", "noise")
            .replace("Worn Bearing / Repeating High-Frequency Impact", "Worn Bearing With Repeating Impacts")
            .replace("EPA / UN E-Waste Monitor", "EPA and UN estimates")
            .replace("s / ", "s of ")
            .replaceAll(" / ", " or ")
            .replaceAll("/", " · ");
    }
}
new MutationObserver(tidyScreen).observe(document.body, {
    subtree: true, childList: true, characterData: true
});
tidyScreen();
