import {expect,it} from 'vitest';
import {passkeyLabel} from '../worker/passkey-label';
it('distinguishes sync and receipt in system account pickers without internal identifiers',()=>{
 expect(passkeyLabel('person@example.com','Person','owner')).toEqual({userName:'person@example.com · iwill sync',userDisplayName:'Person · iwill sync'});
 expect(passkeyLabel('person@example.com',undefined,'recipient')).toEqual({userName:'person@example.com · iwill receive',userDisplayName:'person@example.com · iwill receive'});
});
it('removes control and bidi characters from display metadata',()=>{
 expect(passkeyLabel(' person@example.com\n','\u202ePerson\t','owner').userDisplayName).toBe('Person · iwill sync');
});
