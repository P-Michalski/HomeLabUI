import {IntegrationType} from '../../../../core/models/integrations/integration.model';
import {Presenter} from './widget-content';
import {presentImmich} from '../../immich/immich.presenter';
import {presentNextcloud} from '../../nextcloud/nextcloud.presenter';

/** Integrations whose widgets are described by data rather than by their own components. */
export const DATA_WIDGET_PRESENTERS: Partial<Record<IntegrationType, Presenter>> = {
  [IntegrationType.IMMICH]: presentImmich,
  [IntegrationType.NEXTCLOUD]: presentNextcloud,
};
