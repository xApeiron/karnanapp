import type { ApplicatorProfile, HealthQuestionnaire } from '../types/models';

export const DEFAULT_APPLICATORS: ApplicatorProfile[] = [
  {
    id: 'carmen',
    fullName: 'Carmen Sánchez Valdés',
    sanitaryAuthNumber: '4100101822',
    address: 'C/ Trebujena 14b',
    phone: '622913735',
  },
  {
    id: 'raquel',
    fullName: 'Raquel Castro Reyes',
    sanitaryAuthNumber: '412020B96',
    address: 'C/ Trebujena 14b',
    phone: '622913735',
  },
];

export const DEFAULT_CONSENT_TEMPLATE = `DECRETO 71/2017, 13 DE JUNIO DEL BOJA
Documento de Consentimiento Expreso para someterse a Técnicas de Decoración Corporal - Tattoo

DENOMINACIÓN GENÉRICA DE LA TÉCNICA CORRESPONDIENTE QUE SE VA A APLICAR:
Este documento es suscrito para que la persona usuaria, o quien represente a la misma, preste su consentimiento para ser sometida a la siguiente técnica de decoración corporal: Tattoo.
• Técnica: Tattoo
• Tintas: Pigmentos autorizados por la Agencia Española de Medicamentos y Productos Sanitarios.

DECLARACIÓN Y CONSENTIMIENTO EXPRESO:
Manifiesto que he sido informado/a sobre la técnica de decoración corporal denominada Tattoo (sus características permanentes, riesgos posibles de inflamación, alergia o infección y cuidados posteriores de cicatrización), estando conforme con la aplicación de la técnica a realizar.
Manifiesto que los datos de mi historial médico indicados son ciertos, que he comprendido la información recibida y que he aclarado mis dudas. Por ello, he tomado libremente la decisión de AUTORIZAR LA APLICACIÓN DE LA CITADA TÉCNICA.

PROTECCIÓN DE DATOS:
En cumplimiento de la normativa vigente de Protección de Datos de Carácter Personal (RGPD UE 2016/679 y Ley Orgánica 3/2018 / LO 15/1999), se le informa que los datos personales obtenidos mediante la cumplimentación de este documento serán incorporados al fichero correspondiente con la finalidad exclusiva de la custodia del consentimiento expreso sanitario y obligaciones legales de trazabilidad y facturación. Puede ejercitar sus derechos de acceso, rectificación, supresión, limitación y oposición dirigiendo un escrito al responsable del tratamiento en la dirección del establecimiento (Karnana Tattoo, C/ Trebujena 14b, 11550 Chipiona, Cádiz).`;

export const DEFAULT_BOJA_DATA_PROTECTION_FOOTER = `En cumplimiento de lo dispuesto por la normativa vigente de Protección de Datos de Carácter Personal (RGPD y Ley Orgánica de Protección de Datos), se le informa que los datos personales obtenidos mediante la cumplimentación de este documento van a ser incorporados, para su tratamiento, al correspondiente fichero de datos de carácter personal. Asimismo, se le informa que la recogida y tratamiento de dichos datos tiene como finalidad la custodia del consentimiento expreso necesario para realizar la técnica solicitada. Puede ejercitar los derechos de acceso, rectificación, cancelación/supresión y oposición dirigiendo un escrito al responsable del tratamiento, a la dirección indicada en el apartado 1 de este Anexo.`;

export const DEFAULT_AFTERCARE_TEMPLATE = `GUÍA DE CUIDADOS DE TU NUEVO TATUAJE — KARNANA TATTOO

Los primeros 15 días son clave para que tu tatuaje cure sano, nítido y sin infecciones. Sigue estos pasos:

1. RETIRADA DEL FILM INICIAL:
• Si llevas film transparente clásico: retíralo a las 2 - 3 horas con las manos recién lavadas.
• Si llevas film dérmico adhesivo ("Second Skin"): mantenlo entre 24 y 72 horas según te hayamos indicado en el estudio, y retíralo suavemente bajo agua tibia en la ducha.

2. HIGIENE DIARIA (2 - 3 veces al día durante 12 - 15 días):
• Lávate siempre bien las manos antes de tocar el tatuaje.
• Lava la zona suavemente con agua tibia y jabón neutro (pH neutro, sin perfumes ni esponjas).
• Seca a toquecitos con papel de cocina limpio y desechable (nunca uses toallas de tela usadas).

3. HIDRATACIÓN Y CURA:
• Deja que la piel respire 10 minutos tras secarla.
• Aplica una capa MUY FINA de crema específica regeneradora para tatuajes (sin ahogar la piel).

4. LO QUE DEBES EVITAR DURANTE 15 - 20 DÍAS:
• NO arranques costras ni pellejitos ni te rasques.
• NO sumerjas el tatuaje en piscinas, playa, bañeras, jacuzzis ni saunas (solo duchas rápidas).
• NO expongas el tatuaje al sol directo ni rayos UVA. Una vez curado, usa siempre protector solar SPF 50+.

Ante cualquier duda sobre la curación, contáctanos: Karnana Tattoo (642 075 144 · karnanatattoo@gmail.com).`;

export const EMPTY_HEALTH_QUESTIONNAIRE: HealthQuestionnaire = {
  highBloodPressure: false,
  highBloodPressureDetail: '',
  heartProblems: false,
  heartProblemsDetail: '',
  epilepsy: false,
  epilepsyDetail: '',
  allergies: false,
  allergiesDetail: '',
  vhs: false,
  vhsDetail: '',
  hepatitis: false,
  hepatitisDetail: '',
  skinConditions: false,
  skinConditionsDetail: '',
  additionalNotes: '',
};
