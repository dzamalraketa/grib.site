// Без JavaScript остаются фотографии и раскрываемые ответы.
const inEnglish = document.documentElement.lang === 'en';
document.querySelectorAll('.field-options').forEach(options => {
  const caption = options.closest('figcaption');
  const answer = caption.querySelector('.field-question');
  const result = caption.querySelector('.field-result');
  options.hidden = false;
  options.addEventListener('change', event => {
    const correct = event.target.value === answer.dataset.answer;
    result.textContent = correct
      ? (inEnglish ? 'Correct!' : 'Верно!')
      : (inEnglish ? 'Try again or reveal the answer below.' : 'Попробуйте ещё раз или откройте ответ.');
    answer.open = correct;
  });
});
