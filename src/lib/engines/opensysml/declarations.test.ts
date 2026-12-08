import { describe, expect, it } from 'vitest';
import { isDeclaredMemberId } from './declarations';

describe('isDeclaredMemberId', () => {
  it('keeps members qualified under their owner', () => {
    expect(isDeclaredMemberId('Compressor', null)).toBe(true);
    expect(isDeclaredMemberId('Pkg::Part', 'Pkg')).toBe(true);
    expect(isDeclaredMemberId("Pkg::'spaced name'", 'Pkg')).toBe(true);
    expect(isDeclaredMemberId('Pkg::Part::port', 'Pkg::Part')).toBe(true);
  });

  it('keeps declared names that start with an at sign', () => {
    expect(isDeclaredMemberId('Pkg::@top', 'Pkg')).toBe(true);
    expect(isDeclaredMemberId('Pkg::Part::@pump', 'Pkg::Part')).toBe(true);
    expect(isDeclaredMemberId("Pkg::Part::'@0'", 'Pkg::Part')).toBe(true);
    expect(isDeclaredMemberId('@top', null)).toBe(true);
  });

  it('drops unnamed members listed under positional ids', () => {
    expect(isDeclaredMemberId('Pkg::Part::@0', 'Pkg::Part')).toBe(false);
    expect(isDeclaredMemberId('@0', null)).toBe(false);
  });

  it('drops members the engine derives under element-form ids', () => {
    expect(
      isDeclaredMemberId('Pkg__Action__link_pend0', 'Pkg::Action::link'),
    ).toBe(false);
    expect(
      isDeclaredMemberId(
        'Pkg__States__stop_transitionlink',
        'Pkg::States::stop',
      ),
    ).toBe(false);
    expect(isDeclaredMemberId('Pkg::Other::x', 'Pkg::Part')).toBe(false);
  });
});
