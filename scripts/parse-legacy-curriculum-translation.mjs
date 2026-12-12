import { readFileSync } from 'node:fs';
import ts from 'typescript';

function fail(message) {
    throw new Error(message);
}

function propertyKey(name) {
    if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
        return name.text;
    }

    fail('Computed and unsupported property names are not allowed in curriculum translations.');
}

function readLiteral(node) {
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isTypeAssertionExpression(node)) {
        return readLiteral(node.expression);
    }

    if (ts.isObjectLiteralExpression(node)) {
        const result = {};

        for (const property of node.properties) {
            if (!ts.isPropertyAssignment(property)) {
                fail('Only static property assignments are allowed in curriculum translations.');
            }

            const key = propertyKey(property.name);

            if (Object.hasOwn(result, key)) {
                fail(`Duplicate translation property: ${key}`);
            }

            result[key] = readLiteral(property.initializer);
        }

        return result;
    }

    if (ts.isArrayLiteralExpression(node)) {
        return node.elements.map((element) => {
            if (ts.isSpreadElement(element)) {
                fail('Spread expressions are not allowed in curriculum translations.');
            }

            return readLiteral(element);
        });
    }

    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        return node.text;
    }

    if (ts.isNumericLiteral(node)) {
        return Number(node.text);
    }

    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.NullKeyword) return null;

    fail(`Unsupported non-literal translation syntax at line ${node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1}.`);
}

try {
    const inputPath = process.argv[2];

    if (!inputPath) {
        fail('Usage: node scripts/parse-legacy-curriculum-translation.mjs <source.ts>');
    }

    const source = readFileSync(inputPath, 'utf8');
    const sourceFile = ts.createSourceFile(inputPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const declaration = sourceFile.statements
        .filter(ts.isVariableStatement)
        .flatMap((statement) => [...statement.declarationList.declarations])
        .find((item) => ts.isIdentifier(item.name) && item.name.text === 'PHP_UNIT_1_ENGLISH');

    if (!declaration?.initializer) {
        fail('The TypeScript source must export the PHP_UNIT_1_ENGLISH object.');
    }

    process.stdout.write(`${JSON.stringify(readLiteral(declaration.initializer))}\n`);
} catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : 'The translation source could not be parsed.'}\n`);
    process.exitCode = 1;
}
