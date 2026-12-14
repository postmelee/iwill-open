/** Test actions require an explicit switch, independently of restricted pilot access. */
export const testToolsEnabled=(e:{APP_ENV?:string;TEST_TOOLS_ENABLED?:string})=>e.APP_ENV==='staging'&&e.TEST_TOOLS_ENABLED==='true';
