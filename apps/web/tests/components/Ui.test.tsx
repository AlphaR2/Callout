import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Icon, NavIcon, ShareIcon, Html, Logo, Led, LedClock, VoiceMeter } from '@/callout/ui/Icon';
import { SideTag, CoinDot, Avatar, VTick, PnlPill, ScoreRing, WaveBars } from '@/callout/ui/Bits';
import { Ruler } from '@/callout/ui/Ruler';

describe('Icon, NavIcon, ShareIcon, Html', () => {
  it('Icon draws one svg.ic at the size asked, on the 20 px grid', () => {
    const { container } = render(<Icon name="x" size={16} className="k" />);
    const s = container.querySelector('svg')!;
    expect(s.getAttribute('class')).toBe('ic k');
    expect(s.getAttribute('width')).toBe('16');
    expect(s.getAttribute('viewBox')).toBe('0 0 20 20');
    expect(s.innerHTML.length).toBeGreaterThan(5);
  });
  it('Icon with an unknown name is an empty svg, not a crash', () => {
    const { container } = render(<Icon name="no-such-icon" />);
    expect(container.querySelector('svg.ic')!.innerHTML).toBe('');
  });
  it('NavIcon stacks an outline and a filled icon', () => {
    for (const k of ['trade', 'live', 'you'] as const) {
      const { container } = render(<NavIcon k={k} />);
      expect(container.querySelectorAll('svg').length).toBe(2);
      expect(container.querySelector('svg.nv-o')).toBeTruthy();
      expect(container.querySelector('svg.nv-f')).toBeTruthy();
    }
  });
  it('ShareIcon draws each share mark', () => {
    for (const k of ['x', 'tg', 'wa', 'link', 'more'] as const) {
      const { container } = render(<ShareIcon k={k} />);
      expect(container.querySelector('svg.ic')!.innerHTML.length).toBeGreaterThan(5);
    }
  });
  it('Html renders a library-built string in the tag asked for', () => {
    const { container } = render(<Html as="div" className="z" html="<b>hi</b>" />);
    expect(container.querySelector('div.z b')!.textContent).toBe('hi');
  });
});

describe('Logo, Led, LedClock, VoiceMeter', () => {
  it('Logo draws the mark at the size asked', () => {
    const { container } = render(<Logo size={28} />);
    const s = container.querySelector('svg')!;
    expect(s).toBeTruthy();
    expect(s.getAttribute('width')).toBe('28');
  });
  it('Led draws one seven-segment group per character', () => {
    const a = render(<Led value="1:23" h={20} />).container;
    const b = render(<Led value="12:34" h={20} />).container;
    expect(a.querySelector('.led')).toBeTruthy();
    expect(b.innerHTML.length).toBeGreaterThan(a.innerHTML.length);
  });
  it('LedClock shows minutes and seconds and changes colour in the last ten seconds', () => {
    const calm = render(<LedClock ms={95000} h={20} />).container.innerHTML;
    const hot = render(<LedClock ms={8000} h={20} />).container.innerHTML;
    expect(calm).not.toBe(hot);
    expect(hot.toUpperCase()).toContain('#D7F04A');
  });
  it('VoiceMeter has five bars', () => {
    const { container } = render(<VoiceMeter />);
    expect(container.querySelectorAll('span.vm i').length).toBe(5);
  });
});

describe('SideTag, CoinDot, Avatar, VTick, PnlPill, ScoreRing, WaveBars', () => {
  it('SideTag says LONG or SHORT with the matching class', () => {
    expect(render(<SideTag side="long" />).container.querySelector('.tag.long')!.textContent).toBe('LONG');
    expect(render(<SideTag side="short" />).container.querySelector('.tag.short')!.textContent).toBe('SHORT');
  });
  it('CoinDot shows the first letter on the coin colour', () => {
    const d = render(<CoinDot pair={{ s: 'BTC', color: '#F7931A' }} />).container.querySelector('.dot') as HTMLElement;
    expect(d.textContent).toBe('B');
    expect(d.style.background).toBeTruthy();
  });
  it('Avatar shows initials, and YU for you', () => {
    expect(render(<Avatar analyst={{ key: 'chart_witch', name: 'Chart Witch' }} />).container.querySelector('.av')!.textContent).toBe('CW');
    const you = render(<Avatar analyst={{ key: 'you', name: 'You' }} cls="lg" />).container.querySelector('.av')!;
    expect(you.textContent).toBe('YU');
    expect(you.className).toContain('you');
    expect(you.className).toContain('lg');
  });
  it('VTick carries the verified title', () => {
    expect(render(<VTick />).container.querySelector('.vtick')!.getAttribute('title')).toMatch(/graded by Callout/);
  });
  it('PnlPill is up above zero, dn below, plain at zero', () => {
    expect(render(<PnlPill v={5}>+$5</PnlPill>).container.querySelector('.pnlp')!.className).toContain('up');
    expect(render(<PnlPill v={-5}>−$5</PnlPill>).container.querySelector('.pnlp')!.className).toContain('dn');
    expect(render(<PnlPill v={0}>$0</PnlPill>).container.querySelector('.pnlp')!.className.trim()).toBe('pnlp');
  });
  it('ScoreRing shows the number, a dash for no score, and the label when large', () => {
    expect(render(<ScoreRing score={72} />).container.querySelector('.score b')!.textContent).toBe('72');
    expect(render(<ScoreRing score={null} />).container.querySelector('.score b')!.textContent).toBe('–');
    expect(render(<ScoreRing score={50} size={64} />).container.querySelector('.score small')!.textContent).toBe('SCORE');
    expect(render(<ScoreRing score={50} />).container.querySelector('.score small')).toBeNull();
  });
  it('WaveBars draws the same bars for the same seed', () => {
    const a = render(<div><WaveBars seed={7} /></div>).container, b = render(<div><WaveBars seed={7} /></div>).container, c = render(<div><WaveBars seed={8} n={20} /></div>).container;
    expect(a.querySelectorAll('i').length).toBe(44);
    expect(c.querySelectorAll('i').length).toBe(20);
    expect(a.innerHTML).toBe(b.innerHTML);
  });
});

describe('Ruler', () => {
  const pos = (root: HTMLElement, cls: string) => parseFloat((root.querySelector(cls) as HTMLElement).style.left);
  it('puts the entry a third of the way on a 1:2 long and the price where it is', () => {
    const { container } = render(<Ruler side="long" entry={100} sl={99} tp={102} px={101} />);
    expect(pos(container, '.re')).toBeCloseTo(33.33, 1);
    expect(pos(container, '.rd')).toBeCloseTo(66.67, 1);
    expect((container.querySelector('.rf') as HTMLElement).style.background).toContain('--up');
  });
  it('turns red when a long is below its entry and a short is above it', () => {
    expect((render(<Ruler side="long" entry={100} sl={99} tp={102} px={99.5} />).container.querySelector('.rf') as HTMLElement).style.background).toContain('--dn');
    expect((render(<Ruler side="short" entry={100} sl={101} tp={98} px={100.5} />).container.querySelector('.rf') as HTMLElement).style.background).toContain('--dn');
  });
  it('clamps the price marker to the ends', () => {
    expect(pos(render(<Ruler side="long" entry={100} sl={99} tp={102} px={150} />).container, '.rd')).toBe(100);
    expect(pos(render(<Ruler side="long" entry={100} sl={99} tp={102} px={50} />).container, '.rd')).toBe(0);
  });
  it('still draws with no stop and no take', () => {
    expect(render(<Ruler side="long" entry={100} px={100.2} />).container.querySelector('.ruler')).toBeTruthy();
  });
});
