const REPOSITORY_URL = 'https://github.com/brick-telmo/shaolin-game';

function issueDraftUrl({type, title, details}) {
  const typeLabel = {bug: 'Bug report', idea: 'Idea or improvement', other: 'Other feedback'}[type];
  const url = new URL(`${REPOSITORY_URL}/issues/new`);
  url.searchParams.set('title', title);
  url.searchParams.set('body', `## Feedback type\n${typeLabel}\n\n## What would you like to share?\n${details}\n\n---\nSubmitted through the Five Styles feedback form.`);
  return url.href;
}

function formMarkup(familiar) {
  return `<span class="modal-eyebrow">A NOTE FROM THE COURTYARD</span>
    <h2>Share your feedback.</h2>
    <p>Choose a type and tell us what you think. Please do not include passwords or private information.</p>
    <form id="feedbackForm" data-github-familiar="${familiar}">
      <label class="feedback-field">Feedback type
        <select name="type" required>
          <option value="bug">Something is not working</option>
          <option value="idea">An idea or improvement</option>
          <option value="other">Other feedback</option>
        </select>
      </label>
      <label class="feedback-field">Title
        <input name="title" type="text" minlength="4" maxlength="120" required autocomplete="off" placeholder="A short summary">
      </label>
      <label class="feedback-field">Details
        <textarea name="details" rows="5" maxlength="5000" required placeholder="What happened, or what would you like to see?"></textarea>
      </label>
      <div class="feedback-honeypot" aria-hidden="true"><label>Leave this field empty
        <input name="website" type="text" tabindex="-1" autocomplete="off">
      </label></div>
      <p class="feedback-privacy">Your feedback will be posted as a public GitHub issue.</p>
      <p id="feedbackStatus" class="feedback-status" role="status" aria-live="polite"></p>
      <div class="feedback-actions">
        <button class="primary-button" type="submit">${familiar ? 'CONTINUE ON GITHUB' : 'CREATE ISSUE FOR ME'} <span>↗</span></button>
        <button class="secondary-button" id="feedbackBack" type="button">Back</button>
      </div>
    </form>`;
}

function showQuestion(openDialog) {
  openDialog(`<span class="modal-eyebrow">A NOTE FROM THE COURTYARD</span>
    <h2>Share your feedback.</h2>
    <p>Are you familiar with GitHub? Either way, we can help you share a clear report.</p>
    <div class="feedback-choice">
      <button class="primary-button" id="feedbackFamiliar" type="button">YES, HELP ME WRITE IT <span>↗</span></button>
      <button class="secondary-button" id="feedbackNewToGithub" type="button">NOT REALLY — CREATE IT FOR ME</button>
    </div>`);
  document.getElementById('feedbackFamiliar').onclick = () => showForm(openDialog, true);
  document.getElementById('feedbackNewToGithub').onclick = () => showForm(openDialog, false);
}

function showForm(openDialog, familiar) {
  openDialog(formMarkup(familiar));
  const form = document.getElementById('feedbackForm');
  form.elements.title.focus();
  document.getElementById('feedbackBack').onclick = () => showQuestion(openDialog);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const url = issueDraftUrl(values);
    const status = document.getElementById('feedbackStatus');
    const submit = form.querySelector('[type="submit"]');
    if (familiar) {
      window.open(url, '_blank', 'noopener,noreferrer');
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Open the prefilled issue on GitHub';
      status.replaceChildren(document.createTextNode('A draft is ready. Review it and submit it on GitHub. If a new tab did not open, '), link, document.createTextNode('.'));
      return;
    }

    submit.disabled = true;
    status.textContent = 'Creating your issue…';
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify(values)
      });
      let result;
      try { result = await response.json(); }
      catch { throw new Error('The server returned an unexpected response. Please try again.'); }
      if (!response.ok) throw new Error(result.error || 'Unable to create the issue. Please try again.');
      const issueLink = document.createElement('a');
      issueLink.href = result.issue.url;
      issueLink.target = '_blank';
      issueLink.rel = 'noopener noreferrer';
      issueLink.textContent = `View issue #${result.issue.number}`;
      status.replaceChildren(document.createTextNode('Thank you — your issue was created. '), issueLink);
      form.reset();
      submit.disabled = true;
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Unable to create the issue. Please try again.';
      submit.disabled = false;
    }
  });
}

export function initFeedback(openDialog) {
  document.getElementById('feedbackLink').addEventListener('click', () => showQuestion(openDialog));
}
