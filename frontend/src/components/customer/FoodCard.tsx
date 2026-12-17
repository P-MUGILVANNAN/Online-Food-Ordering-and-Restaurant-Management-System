import { Link } from 'react-router-dom';
import { Clock, Heart, Plus, Star } from 'lucide-react';
import { FoodItem } from '../../types';
import { formatCurrency } from '../../utils/format';

interface FoodCardProps {
  food: FoodItem;
  isFavourite?: boolean;
  onToggleFavourite?: (foodId: string) => void;
  onAddToCart?: (food: FoodItem) => void;
}

export function FoodCard({ food, isFavourite, onToggleFavourite, onAddToCart }: FoodCardProps) {
  const hasDiscount = food.originalPriceMinor > food.sellingPriceMinor;
  const isVeg = food.dietaryType === 'veg' || food.dietaryType === 'vegan';

  return (
    <div className="group bg-white rounded-2xl overflow-hidden shadow-soft hover:shadow-card transition-all duration-300 border border-orange-100/80 flex flex-col">
      <div className="relative h-44 overflow-hidden bg-orange-50">
        <Link to={`/food/${food._id}`}>
          <img
            src={food.images?.[0] || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600'}
            alt={food.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        </Link>
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span
            className={`w-5 h-5 rounded-md bg-white/95 flex items-center justify-center border ${
              isVeg ? 'border-emerald-600' : 'border-red-600'
            }`}
            title={food.dietaryType}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${isVeg ? 'bg-emerald-600' : 'bg-red-600'}`}
            />
          </span>
          {food.isBestSeller && (
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-[#F59E0B] text-white shadow-sm">
              Bestseller
            </span>
          )}
          {food.isChefSpecial && !food.isBestSeller && (
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-[#EA580C] text-white shadow-sm">
              Chef Special
            </span>
          )}
        </div>

        {onToggleFavourite && (
          <button
            onClick={(e) => {
              e.preventDefault();
              onToggleFavourite(food._id);
            }}
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-sm transition"
            aria-label="Toggle favourite"
          >
            <Heart
              className={`w-4 h-4 ${
                isFavourite ? 'fill-red-500 text-red-500' : 'text-gray-600'
              }`}
            />
          </button>
        )}

        {!food.isAvailable && (
          <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
            <span className="px-3 py-1 rounded-full bg-white text-gray-900 text-xs font-bold">
              Currently Unavailable
            </span>
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2 mb-1">
          <Link
            to={`/food/${food._id}`}
            className="font-display font-semibold text-base text-[#1F2937] hover:text-[#EA580C] transition line-clamp-1"
          >
            {food.name}
          </Link>
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold shrink-0">
            <Star className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" />
            {food.averageRating > 0 ? food.averageRating.toFixed(1) : 'New'}
          </span>
        </div>

        <p className="text-xs text-gray-500 line-clamp-2 mb-3 flex-1">{food.description}</p>

        {food.recommendationReason && (
          <p className="text-[11px] font-medium text-[#EA580C] mb-2">
            {food.recommendationReason}
          </p>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-orange-50">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-bold text-base text-[#1F2937]">
                {formatCurrency(food.sellingPriceMinor)}
              </span>
              {hasDiscount && (
                <span className="text-xs text-gray-400 line-through">
                  {formatCurrency(food.originalPriceMinor)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-gray-400 mt-0.5">
              <Clock className="w-3 h-3" />
              <span>{food.prepTimeMinutes} mins</span>
            </div>
          </div>

          {onAddToCart && (
            <button
              disabled={!food.isAvailable}
              onClick={() => onAddToCart(food)}
              className="flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-semibold transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
