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

export type AgentActionType = 'PUBLISH_TRIP' | 'ACCEPT_REQUEST' | 'REJECT_REQUEST';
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

/** Un mensaje de la conversación tal como se muestra en pantalla. */
export interface ChatMessage {
  from: 'user' | 'agent';
  text: string;
  trips?: AgentTrip[];
  action?: AgentAction | null;
  /** true cuando el usuario ya respondió Confirmar/Cancelar en este mensaje. */
  answered?: boolean;
  error?: boolean;
}