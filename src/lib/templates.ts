import type { HealthQuestionnaire } from '../types/models';

export const DEFAULT_CONSENT_TEMPLATE = `1. NATURALEZA DEL PROCEDIMIENTO: Declaro haber sido informado/a de forma clara y comprensible sobre la técnica del tatuaje, consistente en la introducción de pigmentos colorantes en la dermis mediante punción con agujas estériles de un solo uso y tintas homologadas conforme a la normativa vigente (Reglamento REACH UE).

2. CARÁCTER PERMANENTE Y VARIACIONES: Comprendo que un tatuaje es una modificación corporal de carácter irreversible y permanente, cuya eliminación total o parcial requiere procedimientos médicos complejos (como láser) sin garantía absoluta de restaurar el aspecto original de la piel. Asimismo, acepto que durante la cicatrización y el envejecimiento natural de la piel pueden producirse ligeras variaciones de tono o definición.

3. RIESGOS Y POSIBLES COMPLICACIONES: Aun empleando material 100% estéril, desechable y cumpliendo estrictamente los protocolos higiénico-sanitarios, entiendo que existen riesgos inherentes a cualquier erosión cutánea: inflamación temporal, enrojecimiento, escozor, reacciones alérgicas imprevistas a pigmentos o productos de cura, infecciones bacterianas (especialmente si no se siguen las pautas de higiene posteriores) o alteraciones de la cicatrización (queloides o cicatrices hipertróficas).

4. VERACIDAD DE LOS DATOS DE SALUD: Declaro bajo mi responsabilidad que los datos personales y respuestas del cuestionario sanitario facilitados en este documento son ciertos y completos, no habiendo ocultado ninguna patología, alergia, tratamiento farmacológico (como anticoagulantes o retinoides), embarazo ni consumo reciente de alcohol o estupefacientes.

5. CUIDADOS POSTERIORES: Me comprometo a seguir fielmente las instrucciones de higiene y curación entregadas por la profesional tras la sesión, eximiendo al estudio de complicaciones derivadas de una manipulación o cuidado inadecuado de la herida, exposición solar prematura o inmersión en piscinas/mar durante el periodo de cicatrización. In caso de observar signos anómalos de infección o reacción alérgica, acudiré a un profesional sanitario.

6. PROTECCIÓN DE DATOS (RGPD): Los datos personales y sanitarios recogidos en este documento serán tratados de forma estrictamente confidencial con la única finalidad de cumplir las obligaciones legales higiénico-sanitarias, fiscales y de trazabilidad de materiales exigidas por la normativa aplicable, pudiendo ejercer mis derechos de acceso, rectificación o limitación ante la titular del estudio.`;

export const DEFAULT_AFTERCARE_TEMPLATE = `GUÍA DE CUIDADOS DE TU NUEVO TATUAJE

Los primeros 15 días son clave para que tu tatuaje cure sano, nítido y sin infecciones. Sigue estos pasos:

1. RETIRADA DEL FILM INICIAL:
• Si llevas film transparente clásico: retíralo a las 2 - 3 horas con las manos recién lavadas.
• Si llevas film dérmico adhesivo ("Second Skin"): mantenlo entre 24 y 72 horas según te haya indicado tu tatuadora, y retíralo suavemente bajo agua tibia en la ducha tirando en paralelo a la piel.

2. HIGIENE DIARIA (2 - 3 veces al día durante 12 - 15 días):
• Lávate siempre bien las manos antes de tocar el tatuaje.
• Lava la zona suavemente con agua tibia y jabón neutro (pH neutro, sin perfumes ni esponjas).
• Seca a toquecitos con papel de cocina limpio y desechable (nunca uses toallas de tela usadas).

3. HIDRATACIÓN Y CURA:
• Deja que la piel respire 10 minutos tras secarla.
• Aplica una capa MUY FINA de crema específica regeneradora para tatuajes (sin ahogar la piel; menos es más).

4. LO QUE DEBES EVITAR DURANTE 15 - 20 DÍAS:
• NO arranques costras ni pellejitos ni te rasques (da golpecitos suaves o hidrata un poco si pica).
• NO sumerjas el tatuaje en piscinas, playa, bañeras, jacuzzis ni saunas (solo duchas rápidas).
• NO expongas el tatuaje al sol directo ni rayos UVA. Una vez curado, usa siempre protector solar SPF 50+.
• Evita ropa ajustada que roce la zona o ejercicio intenso con sudoración excesiva las primeras 48 - 72 horas.

Ante cualquier duda sobre la curación o si necesitas revisión pasado un mes, escríbeme directamente.`;

export const EMPTY_HEALTH_QUESTIONNAIRE: HealthQuestionnaire = {
  allergies: false,
  allergiesDetail: '',
  skinConditions: false,
  skinConditionsDetail: '',
  medicationsOrAnticoagulants: false,
  medicationsDetail: '',
  chronicOrInfectiousConditions: false,
  conditionsDetail: '',
  pregnantOrNursing: false,
  alcoholOrDrugsLast24h: false,
  hasEatenRecently: true,
  additionalNotes: '',
};
