const { ESLint } = require('eslint');
const fs = require('fs');

(async function main(){
  try{
    const eslint = new ESLint({
      extensions: ['.js'],
      overrideConfigFile: '.eslintrc.json',
      useEslintrc: true,
    });

    const results = await eslint.lintFiles(['app.js', 'routes', 'services', 'utils', 'controllers']);
    const formatter = await eslint.loadFormatter('json');
    const resultText = formatter.format(results);
    fs.writeFileSync('eslint-report-backend.json', resultText, 'utf8');
    console.log('eslint-report-backend.json written, results length:', results.length);
  }catch(err){
    console.error('Error running ESLint programmatically:', err);
    process.exitCode = 2;
  }
})();