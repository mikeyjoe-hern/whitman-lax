export type TokenType = 'attack' | 'midfield' | 'dm' | 'defense' | 'goalie' | 'lsm' | 'ball' | 'cone'

export type Mode = 'select' | 'arrow'

export interface Token {
  id: string
  type: TokenType
  label: string
  x: number
  y: number
  customColor?: string
  /** Has the ball: drawn with an orange outline. */
  hasBall?: boolean
}

export interface ArrowPath {
  id: string
  points: [number, number][]
  color: string
  dashed: boolean
}
