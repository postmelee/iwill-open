import {it,expect} from 'vitest';
import {testToolsEnabled} from '../worker/test-tools';
it('requires explicit opt-in in staging, and never enables production test actions',()=>{
 expect(testToolsEnabled({APP_ENV:'staging'})).toBe(false);
 expect(testToolsEnabled({APP_ENV:'staging',TEST_TOOLS_ENABLED:'false'})).toBe(false);
 expect(testToolsEnabled({APP_ENV:'production',TEST_TOOLS_ENABLED:'true'})).toBe(false);
 expect(testToolsEnabled({APP_ENV:'staging',TEST_TOOLS_ENABLED:'true'})).toBe(true);
});
