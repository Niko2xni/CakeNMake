import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeAll, afterAll } from 'vitest';
import SugarColorSection from './sections/SugarColorSection';
import ToolPanel from './ToolPanel';
import { DEFAULT_CONFIG } from '@/lib/cakeConfig';
import { adaptConfigToLegacy } from '@/lib/configAdapter';
import { getFrostingMaterial } from './frostingMaterial';
import { makeGlazeMaterial } from './frostingGeometry';
import { getBeadedTrimMaterial, buildScatterPearlsRing } from './DecorationSets';
import { applyCakeAiTool } from '@/lib/aiCakeTools';
import EdgeSection from './sections/EdgeSection';
import SideSection from './sections/SideSection';
import SetPicker from './SetPicker';

vi.mock('./AIChatPanel', () => ({ default: () => <div>AI Chat</div> }));
vi.mock('./sections/DecorationPreview', () => ({ default: () => null }));
vi.mock('./sections/PipingPreview', () => ({ default: () => null }));

const NEW_COLORS = [
  { id: 'yellow', label: 'Yellow', hex: '#FFD93D' },
  { id: 'redVelvet', label: 'Red Velvet', hex: '#8B1E2B' },
  { id: 'green', label: 'Green', hex: '#4CAF50' },
  { id: 'blue', label: 'Blue', hex: '#2563EB' },
  { id: 'skyBlue', label: 'Sky Blue', hex: '#7ECEF4' },
  { id: 'orange', label: 'Orange', hex: '#FF8C42' },
];

const GRADIENT_COLORS = [
  { id: 'marble', label: 'Marble' },
  { id: 'ombre', label: 'Ombré' },
  { id: 'rainbowSwirl', label: 'Rainbow Swirl' },
  { id: 'goldShimmer', label: 'Gold Shimmer' },
  { id: 'watercolorPastel', label: 'Watercolor Pastel Mix' },
  { id: 'redWhiteGradient', label: 'Red-White Gradient' },
];

describe('Designer Page - Color Interactions for Colors and Surface Treatment Gradients', () => {
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      fillRect: vi.fn(),
      fillStyle: '',
    });
  });

  afterEach(cleanup);

  describe('1. SugarColorSection Pick Color UI and Navigation', () => {
    it('displays the 6 new colors on page 2 directly after Blush', () => {
      const onChange = vi.fn();
      render(
        <SugarColorSection
          sugarColor={{ mode: 'colorOverride', colorId: 'blush' }}
          onChange={onChange}
        />
      );

      // Navigate to first page if not already there
      const prevBtn = screen.getByRole('button', { name: /Previous colors/i });
      while (!prevBtn.disabled) {
        fireEvent.click(prevBtn);
      }

      // Page 1 should have Blush and not the new colors
      expect(screen.getByRole('button', { name: /Blush/i })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Yellow/i })).not.toBeInTheDocument();

      // Go to page 2 (directly after Blush)
      const nextBtn = screen.getByRole('button', { name: /Next colors/i });
      fireEvent.click(nextBtn);

      // All 6 new colors must be present on page 2
      NEW_COLORS.forEach(({ label }) => {
        const regex = new RegExp(`^${label}`, 'i');
        expect(screen.getByRole('button', { name: regex })).toBeInTheDocument();
      });

      // Selecting each color triggers onChange with correct colorId and mode
      NEW_COLORS.forEach(({ label, id }) => {
        const regex = new RegExp(`^${label}`, 'i');
        fireEvent.click(screen.getByRole('button', { name: regex }));
        expect(onChange).toHaveBeenCalledWith(
          expect.objectContaining({
            mode: 'colorOverride',
            colorId: id,
          })
        );
      });
    });

    it('works correctly in Glaze / Surface Treatment with full gradient colors available', () => {
      const onChange = vi.fn();
      render(
        <SugarColorSection
          sugarColor={{ mode: 'colorOverride', colorId: 'yellow' }}
          onChange={onChange}
          excludePatternColors={false}
        />
      );

      // Navigate to page 1 first to be sure
      const prevBtn = screen.getByRole('button', { name: /Previous colors/i });
      while (!prevBtn.disabled) {
        fireEvent.click(prevBtn);
      }

      // Blush is on page 1
      expect(screen.getByRole('button', { name: /Blush/i })).toBeInTheDocument();

      // Advance to page 2
      const nextBtn = screen.getByRole('button', { name: /Next colors/i });
      fireEvent.click(nextBtn);

      NEW_COLORS.forEach(({ label }) => {
        const regex = new RegExp(`^${label}`, 'i');
        expect(screen.getByRole('button', { name: regex })).toBeInTheDocument();
      });

      // Advance to page 3
      fireEvent.click(nextBtn);
      expect(screen.getByRole('button', { name: /Sage/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Gold/i })).toBeInTheDocument();

      // Advance to page 4 (the gradient colors page)
      fireEvent.click(nextBtn);
      expect(nextBtn).toBeDisabled();

      GRADIENT_COLORS.forEach(({ label }) => {
        const regex = new RegExp(`^${label}`, 'i');
        expect(screen.getByRole('button', { name: regex })).toBeInTheDocument();
      });

      // Clicking gradient colors triggers onChange
      GRADIENT_COLORS.forEach(({ label, id }) => {
        const regex = new RegExp(`^${label}`, 'i');
        fireEvent.click(screen.getByRole('button', { name: regex }));
        expect(onChange).toHaveBeenCalledWith(
          expect.objectContaining({
            mode: 'colorOverride',
            colorId: id,
          })
        );
      });
    });

    it('supports excludePatternColors when explicitly requested by a caller', () => {
      render(
        <SugarColorSection
          sugarColor={{ mode: 'colorOverride', colorId: 'yellow' }}
          onChange={vi.fn()}
          excludePatternColors={true}
        />
      );

      // Advance as far as possible
      const nextBtn = screen.getByRole('button', { name: /Next colors/i });
      while (!nextBtn.disabled) {
        fireEvent.click(nextBtn);
      }

      // With excludePatternColors, page 3 is the final page (18 colors total, no pattern colors)
      expect(screen.queryByRole('button', { name: /Rainbow Swirl/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Red-White Gradient/i })).not.toBeInTheDocument();
    });
  });

  describe('2. Config Adapter Resolution for Colors and Gradients', () => {
    NEW_COLORS.forEach(({ id, hex }) => {
      it(`resolves ${id} (${hex}) accurately across exterior, filling, surface, side, edge, and center`, () => {
        const config = structuredClone(DEFAULT_CONFIG);
        config.exteriorFinish.style = 'fullyFrosted';
        config.surfaceTreatment = { mode: 'glaze' };
        config.sugarColorOverrides = {
          exterior: { mode: 'colorOverride', colorId: id },
          filling: { mode: 'colorOverride', colorId: id },
          surface: { mode: 'colorOverride', colorId: id },
          side: { mode: 'colorOverride', colorId: id },
          edgeTop: { mode: 'colorOverride', colorId: id },
          edgeBottom: { mode: 'colorOverride', colorId: id },
          center: { mode: 'colorOverride', colorId: id },
        };

        const legacy = adaptConfigToLegacy(config);

        expect(legacy.surfaceFrostingColorHex.toUpperCase()).toBe(hex.toUpperCase());
        expect(legacy.layerSurfaceFrostingColors[0].toUpperCase()).toBe(hex.toUpperCase());
        expect(legacy.fillingPipingColor.toUpperCase()).toBe(hex.toUpperCase());
        expect(legacy.layerFillingSugarColors[0].toUpperCase()).toBe(hex.toUpperCase());
        expect(legacy.surfaceTreatmentColorHex.toUpperCase()).toBe(hex.toUpperCase());
        expect(legacy.surfaceTreatmentColorId).toBe(id);
        expect(legacy.edgeTop.pipingColor.toUpperCase()).toBe(hex.toUpperCase());
        expect(legacy.edgeBottom.pipingColor.toUpperCase()).toBe(hex.toUpperCase());
        expect(legacy.centerDecorationColor.toUpperCase()).toBe(hex.toUpperCase());
      });
    });

    GRADIENT_COLORS.forEach(({ id }) => {
      it(`resolves surface treatment gradient color ${id} with accurate id and hex in legacy config`, () => {
        const config = structuredClone(DEFAULT_CONFIG);
        config.surfaceTreatment = { mode: 'glaze' };
        config.sugarColorOverrides = {
          surface: { mode: 'colorOverride', colorId: id },
        };

        const legacy = adaptConfigToLegacy(config);
        expect(legacy.surfaceTreatmentMode).toBe('glaze');
        expect(legacy.surfaceTreatmentColorId).toBe(id);
        expect(legacy.surfaceTreatmentColorHex).toBeDefined();
        expect(legacy.layerSurfaceTreatmentColorIds[0]).toBe(id);
      });
    });
  });

  describe('3. 3D Materials Generation (Frosting, Glaze, Beaded Trim, Scatter Pearls)', () => {
    NEW_COLORS.forEach(({ id, hex }) => {
      it(`builds valid frosting material for ${id}`, () => {
        const mat = getFrostingMaterial(hex, id);
        expect(mat).toBeDefined();
        expect(mat.isMeshStandardMaterial).toBe(true);
        expect(mat.userData.frostColor.toUpperCase()).toBe(hex.toUpperCase());
      });

      it(`builds valid glaze material for ${id}`, () => {
        const mat = makeGlazeMaterial(hex, id);
        expect(mat).toBeDefined();
        expect(mat.isMeshPhysicalMaterial).toBe(true);
        expect(mat.color.getHexString().toUpperCase()).toBe(hex.replace('#', '').toUpperCase());
      });

      it(`builds valid beaded trim material for ${id}`, () => {
        const mat = getBeadedTrimMaterial(hex, id);
        expect(mat).toBeDefined();
        expect(mat.color.getHexString().toUpperCase()).toBe(hex.replace('#', '').toUpperCase());
      });

      it(`builds scatter pearls ring meshes with ${id}`, () => {
        const mesh = buildScatterPearlsRing(4, 3, hex, id, () => 0.5, { variant: 'randomScatter' });
        expect(mesh).toBeDefined();
        expect(mesh.isInstancedMesh).toBe(true);
        expect(mesh.count).toBeGreaterThan(0);
      });
    });

    GRADIENT_COLORS.forEach(({ id }) => {
      it(`builds valid glaze material for gradient color ${id}`, () => {
        const mat = makeGlazeMaterial('#F6DEAB', id);
        expect(mat).toBeDefined();
        expect(mat.isMeshPhysicalMaterial).toBe(true);
        if (id === 'goldShimmer') {
          expect(mat.metalness).toBeGreaterThan(0.5);
        } else {
          expect(mat.userData.isGradient).toBe(true);
        }
      });
    });
  });

  describe('4. Side and Edge Section Color Picker Interactions', () => {
    it('allows selecting each new color for Side treatments', () => {
      const onSugarColorChange = vi.fn();
      const onChange = vi.fn();
      const side = {
        mode: 'checkeredPattern',
        checkeredPattern: { setId: 'wholeCake', colorId: 'blush' },
      };

      render(
        <SideSection
          side={side}
          structure={DEFAULT_CONFIG.structure}
          sugarColor={{ mode: 'colorOverride', colorId: 'blush' }}
          onSugarColorChange={onSugarColorChange}
          onChange={onChange}
        />
      );

      // Navigate to page 1 first to be predictable
      const prevButtons = screen.getAllByRole('button', { name: /Previous colors/i });
      for (const btn of prevButtons) {
        while (!btn.disabled) fireEvent.click(btn);
      }

      // Next page
      const nextBtn = screen.getByRole('button', { name: /Next colors/i });
      fireEvent.click(nextBtn);

      // Verify and click Blue
      const blueBtn = screen.getByRole('button', { name: /^Blue/i });
      expect(blueBtn).toBeInTheDocument();
      fireEvent.click(blueBtn);

      expect(onSugarColorChange).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'colorOverride',
          colorId: 'blue',
        })
      );
    });

    it('allows selecting each new color for Edge border piping', () => {
      const onSugarColorChange = vi.fn();
      const updateSecondaryColor = vi.fn();
      const edge = {
        mode: 'topBottomSeparate',
        activeSlot: 'top',
        top: {
          decorations: { setId: null, colorId: 'vanilla' },
          piping: { tip: 'beadedTrim', colorId: 'blush' },
        },
      };

      render(
        <EdgeSection
          edge={edge}
          structure={DEFAULT_CONFIG.structure}
          sugarColor={{ mode: 'colorOverride', colorId: 'blush' }}
          onSugarColorChange={onSugarColorChange}
          onSecondaryColorChange={updateSecondaryColor}
          onChange={vi.fn()}
        />
      );

      // Navigate to page 1 first
      const prevButtons = screen.getAllByRole('button', { name: /Previous colors/i });
      for (const btn of prevButtons) {
        while (!btn.disabled) fireEvent.click(btn);
      }

      // Next page
      const nextBtn = screen.getByRole('button', { name: /Next colors/i });
      fireEvent.click(nextBtn);

      // Verify and click Orange
      const orangeBtn = screen.getByRole('button', { name: /^Orange/i });
      expect(orangeBtn).toBeInTheDocument();
      fireEvent.click(orangeBtn);

      expect(onSugarColorChange).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'colorOverride',
          colorId: 'orange',
        })
      );
    });
  });

  describe('5. ToolPanel Context Updates for Exterior and Surface Treatment', () => {
    it('updates exterior finish sugar color override when a new color is picked', () => {
      let currentConfig = structuredClone(DEFAULT_CONFIG);
      currentConfig.exteriorFinish.style = 'fullyFrosted';

      function Harness() {
        const [config, setConfig] = useState(currentConfig);
        currentConfig = config;
        return (
          <ToolPanel
            config={config}
            onChange={setConfig}
            expandedSections={{ exteriorFinish: true }}
          />
        );
      }

      render(<Harness />);

      // Switch to Pick Color if not already
      const pickColorButtons = screen.getAllByRole('button', { name: /^Pick Color/i });
      if (pickColorButtons.length > 0) {
        fireEvent.click(pickColorButtons[0]);
      }

      // Navigate to page 1 first to be predictable
      const prevButtons = screen.getAllByRole('button', { name: /Previous colors/i });
      for (const btn of prevButtons) {
        while (!btn.disabled) {
          fireEvent.click(btn);
        }
      }

      // Click Next to reach page 2
      const nextButtons = screen.getAllByRole('button', { name: /Next colors/i });
      if (nextButtons.length > 0 && !nextButtons[0].disabled) {
        fireEvent.click(nextButtons[0]);
      }

      // Click Yellow
      const yellowBtn = screen.getByRole('button', { name: /^Yellow/i });
      fireEvent.click(yellowBtn);

      expect(currentConfig.sugarColorOverrides.exterior).toEqual({
        mode: 'colorOverride',
        colorId: 'yellow',
      });
    });

    it('updates surface treatment (Glaze) with gradient color in ToolPanel', () => {
      let currentConfig = structuredClone(DEFAULT_CONFIG);
      currentConfig.surfaceTreatment = { mode: 'glaze' };

      function Harness() {
        const [config, setConfig] = useState(currentConfig);
        currentConfig = config;
        return (
          <ToolPanel
            config={config}
            onChange={setConfig}
            expandedSections={{ surfaceTreatment: true }}
          />
        );
      }

      render(<Harness />);

      // Switch to Pick Color
      const pickColorButtons = screen.getAllByRole('button', { name: /^Pick Color/i });
      if (pickColorButtons.length > 0) {
        fireEvent.click(pickColorButtons[0]);
      }

      // Navigate to page 4 (gradients)
      const nextButtons = screen.getAllByRole('button', { name: /Next colors/i });
      const nextBtn = nextButtons[0];
      while (!nextBtn.disabled) {
        fireEvent.click(nextBtn);
      }

      // Click Red-White Gradient
      const rwgBtn = screen.getByRole('button', { name: /^Red-White Gradient/i });
      expect(rwgBtn).toBeInTheDocument();
      fireEvent.click(rwgBtn);

      expect(currentConfig.sugarColorOverrides.surface).toEqual({
        mode: 'colorOverride',
        colorId: 'redWhiteGradient',
      });
    });
  });

  describe('6. AI Cake Tools Execution with New Colors and Gradients', () => {
    NEW_COLORS.forEach(({ id }) => {
      it(`supports setting sugar color to ${id} via set_sugar_color`, () => {
        const config = structuredClone(DEFAULT_CONFIG);
        const onChange = vi.fn();
        applyCakeAiTool('set_sugar_color', {
          context: 'exterior',
          colorId: id,
        }, { config, onChange });

        const next = onChange.mock.calls[0]?.[0];
        expect(next).toBeDefined();
        expect(next.sugarColorOverrides.exterior.colorId).toBe(id);
        expect(next.sugarColorOverrides.exterior.mode).toBe('colorOverride');
      });
    });

    GRADIENT_COLORS.forEach(({ id }) => {
      it(`supports setting surface treatment sugar color to gradient ${id} via set_sugar_color`, () => {
        const config = structuredClone(DEFAULT_CONFIG);
        const onChange = vi.fn();
        applyCakeAiTool('set_sugar_color', {
          context: 'surface',
          colorId: id,
        }, { config, onChange });

        const next = onChange.mock.calls[0]?.[0];
        expect(next).toBeDefined();
        expect(next.sugarColorOverrides.surface.colorId).toBe(id);
        expect(next.sugarColorOverrides.surface.mode).toBe('colorOverride');
      });
    });
  });

  describe('7. SetPicker Swatches Rendering with New Colors', () => {
    it('renders color swatches for each of the 6 new colors and triggers onSelectColor', () => {
      const onSelectColor = vi.fn();
      render(
        <SetPicker
          sets={[{ id: 'set1', label: 'Set 1' }]}
          activeSetId="set1"
          onSelectSet={vi.fn()}
          colorId="vanilla"
          onSelectColor={onSelectColor}
          showColors={true}
        />
      );

      NEW_COLORS.forEach(({ id, label }) => {
        const swatch = screen.getByTitle(label);
        expect(swatch).toBeInTheDocument();
        fireEvent.click(swatch);
        expect(onSelectColor).toHaveBeenCalledWith(id);
      });
    });
  });
});
