// Initial supported-market scope. This is a coarse enrollment check, not proof of residence.
// EU 27, EEA non-EU members, UK, and EU territories with separate country codes.
const excluded = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB AX GF GP MQ RE MF YT'.split(' '));
export function signupRegionExcluded(country:unknown){return typeof country==='string'&&excluded.has(country.toUpperCase());}
export const availabilityCopy = {
 ko:'초기 서비스는 EU/EEA·영국을 지원 대상에서 제외합니다. 해당 지역에서는 신규 계정과 수신인 등록을 지원하지 않습니다.',
 en:'The initial service excludes the EU/EEA and the UK. New account and recipient enrollment are not supported in these regions.'
};
