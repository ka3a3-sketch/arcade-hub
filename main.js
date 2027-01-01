// js/main.js
import * as core from './core.js';
import * as iceUpgrade from './iceUpgrade.js';
import * as escape from './escape.js';
import * as mines from './mines.js';
import * as tonConnect from './tonConnect.js';

console.log("Arcade Hub модули успешно загружены!");

window.openDepositModal = function() {
    const modal = document.getElementById('depositModal');
    if (modal) modal.style.display = 'flex';
};
window.closeDepositModal = function() {
    const modal = document.getElementById('depositModal');
    if (modal) modal.style.display = 'none';
};

function hideLoader() {
    const loader = document.getElementById('app-loader');
    if (loader) loader.classList.add('hide');
}
setTimeout(hideLoader, 500);
setTimeout(hideLoader, 1500);
window.addEventListener('load', hideLoader);
import './events.js';
import './extra.js';
