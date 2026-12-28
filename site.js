// Menu button on small screens
const menuButton = document.querySelector('.menu-button');
const menu = document.querySelector('#menu');
const setMenu = open => {
    menu.classList.toggle('open', open);
    menuButton.setAttribute('aria-expanded', open);
};
menuButton.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
menu.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') setMenu(false); });

// Split the About statement into words so they can darken as the reader scrolls
const statement = document.querySelector('.statement');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!calm) {
    statement.innerHTML = statement.textContent.trim().split(/\s+/).map(word => `<span>${word}</span>`).join(' ');
}
const words = [...statement.querySelectorAll('span')];

// Highlight the current section, fill the progress bar
const links = [...menu.querySelectorAll('a')];
const sections = links.map(link => document.querySelector(link.getAttribute('href')));
const progress = document.querySelector('.progress');
let queued = false;
const update = () => {
    queued = false;
    const page = document.documentElement;
    const room = page.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${room > 0 ? scrollY / room : 0})`;

    let current = -1;
    sections.forEach((section, i) => { if (section.getBoundingClientRect().top < innerHeight * 0.4) current = i; });
    if (room - scrollY < 4) current = sections.length - 1;
    links.forEach((link, i) => i === current ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current'));

    const box = statement.getBoundingClientRect();
    const read = (innerHeight * 0.85 - box.top) / (innerHeight * 0.4);
    words.forEach((word, i) => word.classList.toggle('unread', i / words.length > read));
};
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', queue);
update();
