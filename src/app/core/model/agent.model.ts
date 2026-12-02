/** Viaje que devuelve el agente (US21). departure viene como "AAAA-MM-DD HH:mm". */
export interface AgentTrip {
  id: number;
  driverName: string;
  origin: string;
  destination: string;
  zone: string;
  departure: string;
  availableSeats: number;
  pricePerSeat: number;
}

export type AgentActionType =
  | 'PUBLISH_TRIP' | 'ACCEPT_REQUEST' | 'REJECT_REQUEST' | 'REQUEST_SEAT'
  | 'CANCEL_SEAT' | 'CANCEL_TRIP' | 'COMPLETE_TRIP' | 'RATE' | 'VEHICLE' | 'REPORT';
export type AgentActionStatus = 'CONFIRMATION_REQUIRED' | 'DONE' | 'MISSING_DATA' | 'AMBIGUOUS' | 'NOT_FOUND' | 'ERROR';

/** Resultado de una acción del agente (US24). */
export interface AgentAction {
  type: AgentActionType;
  status: AgentActionStatus;
  detail: string | null;
  id: number | null;
}

export interface AgentChatResponse {
  message: string;
  trips: AgentTrip[] | null;
  action: AgentAction | null;
}

/** Voz: lo que entendió, la respuesta y el audio (mp3 en Base64). */
export interface AgentVoiceResponse {
  transcript: string;
  response: AgentChatResponse;
  audio: string;
}

/** Un mensaje de la conversación tal como se muestra en pantalla. */
export interface ChatMessage {
  from: 'user' | 'agent';
  text: string;
  trips?: AgentTrip[];
  action?: AgentAction | null;
  /** true cuando el usuario ya respondió Confirmar/Cancelar en este mensaje. */
  answered?: boolean;
  error?: boolean;
  /** El mensaje del usuario vino por voz. */
  voice?: boolean;
  /** Respuesta hablada del agente (data URL mp3), para volver a escucharla. */
  audio?: string;

    /** El mensaje de voz se está procesando (todavía no llega lo que dijiste). */
  pending?: boolean;
}

/** Saludo con contexto al abrir el asistente (GET /agent/welcome). */
export interface AgentWelcome {
  message: string;
  suggestions: string[];
}
