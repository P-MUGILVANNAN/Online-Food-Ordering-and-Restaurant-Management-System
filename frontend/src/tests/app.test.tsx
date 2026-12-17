import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { formatCurrency, getStatusColor } from '../utils/format';
import { FoodCard } from '../components/customer/FoodCard';
import { FoodItem } from '../types';

describe('Frontend utilities and components', () => {
  it('formats minor units as INR currency', () => {
    expect(formatCurrency(31900)).toBe('₹319');
    expect(formatCurrency(14950)).toBe('₹149.50');
  });

  it('returns status badge classes', () => {
    expect(getStatusColor('Delivered')).toContain('emerald');
    expect(getStatusColor('Cancelled')).toContain('red');
  });

  it('renders FoodCard with price, rating, and availability', () => {
    const sampleFood: FoodItem = {
      _id: 'f1',
      name: 'Hyderabadi Chicken Dum Biryani',
      slug: 'biryani-chicken',
      description: 'Slow-cooked aromatic basmati rice',
      categoryId: 'c1',
      branchIds: [],
      images: [],
      originalPriceMinor: 34900,
      sellingPriceMinor: 31900,
      dietaryType: 'non-veg',
      spiceLevels: ['medium', 'hot'],
      ingredientsList: ['Basmati Rice'],
      allergens: [],
      prepTimeMinutes: 25,
      addonIds: [],
      isAvailable: true,
      isFeatured: true,
      isBestSeller: true,
      isChefSpecial: false,
      isTrending: false,
      averageRating: 4.8,
      reviewCount: 12,
      orderCount: 50,
    };

    render(
      <MemoryRouter>
        <FoodCard food={sampleFood} onAddToCart={() => {}} />
      </MemoryRouter>
    );

    expect(screen.getByText('Hyderabadi Chicken Dum Biryani')).toBeInTheDocument();
    expect(screen.getByText('₹319')).toBeInTheDocument();
    expect(screen.getByText('4.8')).toBeInTheDocument();
    expect(screen.getByText('Bestseller')).toBeInTheDocument();
  });
});
