import { describe, expect, it } from 'vitest'
import { rgb } from './lineeMappa'

describe('colori delle linee', () => {
  it('legge #rrggbb e #rgb', () => {
    expect(rgb('#3d86ff')).toEqual([61, 134, 255, 255])
    expect(rgb('#ffa23a', 100)).toEqual([255, 162, 58, 100])
    expect(rgb('#fff')).toEqual([255, 255, 255, 255])
  })
  it('un colore non valido torna all’azzurro delle tappe', () => {
    expect(rgb('var(--x)')).toEqual([61, 134, 255, 255])
  })
})
