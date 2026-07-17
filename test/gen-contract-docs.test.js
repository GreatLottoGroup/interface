import { describe, it, expect } from 'vitest';

import { extractExternalInterface } from '../scripts/gen-contract-docs.mjs';

// A miniature forge-doc contract.md covering every filter case.
const SAMPLE = `# Foo
[Git Source](https://github.com/x/y/blob/abc/Foo.sol)

**Inherits:**
Bar, [IFoo](/contracts/interfaces/IFoo.sol/interface.IFoo.md)

**Title:**
Foo

Some notice text.

## State Variables
### _secret

\`\`\`solidity
uint256 internal _secret;
\`\`\`

## Functions
### constructor


\`\`\`solidity
constructor(address owner_) Bar(owner_);
\`\`\`

### doPublic

Does a public thing. See [doPublic](/contracts/Foo.sol/contract.Foo.md#dopublic).


\`\`\`solidity
function doPublic(uint256 x) external returns (bool);
\`\`\`
**Parameters**

|Name|Type|Description|
|----|----|-----------|
|\`x\`|\`uint256\`|the x|

### _doInternal


\`\`\`solidity
function _doInternal() internal view returns (uint256);
\`\`\`

### viewGetter


\`\`\`solidity
function viewGetter() public view returns (uint256);
\`\`\`
`;

describe('extractExternalInterface', () => {
    const out = extractExternalInterface(SAMPLE);

    it('keeps the header block (name / title / notice)', () => {
        expect(out).toContain('# Foo');
        expect(out).toContain('Some notice text.');
    });

    it('keeps external and public functions', () => {
        expect(out).toContain('### doPublic');
        expect(out).toContain('### viewGetter');
    });

    it('drops internal / private functions and the constructor', () => {
        expect(out).not.toContain('_doInternal');
        expect(out).not.toContain('### constructor');
    });

    it('drops the State Variables section', () => {
        expect(out).not.toContain('_secret');
    });

    it('neutralises mdbook-relative links into inline code, keeps absolute links', () => {
        expect(out).not.toMatch(/\]\(\//);          // no "](/contracts/..." links
        expect(out).toContain('`IFoo`');            // inherits link → code
        expect(out).toContain('`doPublic`');        // in-text link → code
        expect(out).toContain('https://github.com/x/y'); // Git Source (absolute) preserved
    });

    it('preserves the Parameters table for kept functions', () => {
        expect(out).toContain('**Parameters**');
    });
});
