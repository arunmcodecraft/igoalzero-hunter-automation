import * as fs from 'fs-extra';

try {
  fs.emptyDirSync('test-results');
} catch (error) {
  console.log('Folder not created! ' + error);
}
