import { defineParameterType } from '@cucumber/cucumber';

defineParameterType({
  name: 'jObj',
  // Regex: Matches anything starting with '{' and ending with '}'
  regexp: /\{[^{}]+\}/,
  transformer: (string) => {
    // Replace single quotes with double quotes to make valid JSON
    const jsonString = string.replace(/'/g, '"'); // Remove the outer curly braces

    return JSON.parse(jsonString);
  },
});

defineParameterType({
  name: 'list',
  regexp: /"([^"]+?)"/,
  transformer: (input: string) =>
    input
      .replace(/^\[|\]$/g, '')
      .split(',')
      .map((item) => item.trim()),
});
