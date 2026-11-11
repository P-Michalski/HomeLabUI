import {provideTranslateService} from '@ngx-translate/core';

// Providers every unit test gets. Most components translate their texts, so they need TranslateService;
// without a loader the pipe shows the keys, which is fine for tests.
const testProviders = [provideTranslateService({fallbackLang: 'en'})];

export default testProviders;
