const grid = document.querySelector('#targets');
const message = document.querySelector('#message');
const checkedAt = document.querySelector('#checked-at');
const refresh = document.querySelector('#refresh');
let requestSequence = 0;

function address(target) {
  const host = target.host.includes(':') ? `[${target.host}]` : target.host;
  return `${host}:${target.port}${target.path ?? ''}`;
}

function render(data) {
  grid.replaceChildren();
  checkedAt.textContent = `Last checked ${new Date(data.checkedAt).toLocaleString()}`;
  message.textContent = data.targets.length ? '' : 'No targets configured.';
  for (const target of data.targets) {
    const card = document.createElement('article');
    card.className = `target-card ${target.status}`;
    card.innerHTML = `<div><h2></h2><p class="address"></p></div><p class="state" aria-label="Status"></p>`;
    card.querySelector('h2').textContent = target.name;
    card.querySelector('.address').textContent = address(target);
    card.querySelector('.state').textContent = target.status.toUpperCase();
    grid.append(card);
  }
}

async function fetchStatus() {
  const sequence = ++requestSequence;
  refresh.disabled = true;
  if (!grid.children.length) message.textContent = 'Loading status...';
  try {
    const response = await fetch('/api/status');
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    const data = await response.json();
    if (sequence === requestSequence) render(data);
  } catch (error) {
    if (sequence === requestSequence) message.textContent = `Unable to load status: ${error.message}`;
  } finally {
    if (sequence === requestSequence) refresh.disabled = false;
  }
}

refresh.addEventListener('click', fetchStatus);
fetchStatus();
setInterval(fetchStatus, 10000);
