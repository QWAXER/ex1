const BaseJoi = require('joi');

const messages = {
  'string.base': 'должно быть строкой',
  'string.empty': 'не может быть пустым',
  'string.min': 'минимум {{#limit}} символа',
  'string.max': 'максимум {{#limit}} символов',
  'string.email': 'неверный формат',
  'string.pattern.base': 'неверный формат',
  'number.base': 'должно быть числом',
  'number.integer': 'должно быть целым числом',
  'number.min': 'должно быть не меньше {{#limit}}',
  'number.max': 'должно быть не больше {{#limit}}',
  'any.required': 'обязательное поле',
  'any.only': 'недопустимое значение',
  'any.invalid': 'некорректное значение',
  'object.min': 'нужно передать хотя бы одно поле',
  'object.unknown': 'недопустимое поле',
  'any.unknown': 'недопустимое поле',
  'array.base': 'должен быть массивом',
  'array.min': 'минимум {{#limit}} элемент',
  'array.max': 'максимум {{#limit}} элементов',
};

const Joi = BaseJoi.defaults((schema) => schema.messages(messages));

const GROUP_PATTERN = /^ББМО-\d{2}-\d{2}$/;
const SORT_PATTERN = /^-?(name|email|age|course|created_at)$/;

const email = Joi.string().trim().lowercase().email({ tlds: { allow: false } }).label('email');
const name = Joi.string().trim().min(2).max(100).label('name');
const groupName = Joi.string().trim().pattern(GROUP_PATTERN).label('group_name');
const age = Joi.number().integer().min(16).max(100).label('age');
const course = Joi.number().integer().min(1).max(4).label('course');
const password = Joi.string().min(6).max(100).label('password');
const role = Joi.string().valid('user', 'admin', 'moderator').label('role');

const createUser = Joi.object({
  name: name.required(),
  email: email.required(),
  group_name: groupName.required(),
  age: age.required(),
  course: course.default(1),
  password: password.optional(),
  role: role.optional(),
}).unknown(false);

const updateUser = Joi.object({
  name: name.optional(),
  email: email.optional(),
  group_name: groupName.optional(),
  age: age.optional(),
  course: course.optional(),
  password: password.optional(),
  role: role.optional(),
})
  .min(1)
  .unknown(false);

const listQuery = Joi.object({
  page: Joi.number().integer().min(1).default(1).label('page'),
  limit: Joi.number().integer().min(1).max(100).default(10).label('limit'),
  group_name: groupName.optional(),
  course: course.optional(),
  age_min: age.optional(),
  age_max: age.optional(),
  sort: Joi.string().pattern(SORT_PATTERN).default('-created_at').label('sort'),
  search: Joi.string().trim().max(100).allow('').optional().label('search'),
  role: role.optional(),
  include_deleted: Joi.boolean().default(false).label('include_deleted'),
}).custom((value, helpers) => {
  if (
    value.age_min !== undefined &&
    value.age_max !== undefined &&
    value.age_min > value.age_max
  ) {
    return helpers.error('any.invalid');
  }
  return value;
});

const searchQuery = Joi.object({
  q: Joi.string().trim().min(1).max(100).required().label('q'),
  limit: Joi.number().integer().min(1).max(100).default(20).label('limit'),
}).unknown(false);

const register = Joi.object({
  name: name.required(),
  email: email.required(),
  password: password.required(),
  group_name: groupName.optional(),
  age: age.optional(),
  course: course.optional(),
}).unknown(false);

const login = Joi.object({
  email: email.required(),
  password: Joi.string().required().label('password'),
}).unknown(false);

const refresh = Joi.object({
  refreshToken: Joi.string().required().label('refreshToken'),
}).unknown(false);

const importUsers = Joi.array().items(createUser).min(1).max(1000);

module.exports = {
  createUser,
  updateUser,
  listQuery,
  searchQuery,
  register,
  login,
  refresh,
  importUsers,
  GROUP_PATTERN,
};
