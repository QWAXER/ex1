const button = document.getElementById('ping');
const result = document.getElementById('result');

button.addEventListener('click', () => {
  result.textContent = 'JavaScript работает. Группа: 478';
});
