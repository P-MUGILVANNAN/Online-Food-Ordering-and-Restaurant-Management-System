import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface CartUiState {
  selectedBranchId: string;
  deliveryLocationLabel: string;
  itemCount: number;
}

const initialState: CartUiState = {
  selectedBranchId: localStorage.getItem('rms_branch_id') || '',
  deliveryLocationLabel: localStorage.getItem('rms_location_label') || 'Indiranagar, Bengaluru',
  itemCount: 0,
};

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    setSelectedBranch(state, action: PayloadAction<string>) {
      state.selectedBranchId = action.payload;
      localStorage.setItem('rms_branch_id', action.payload);
    },
    setDeliveryLocation(state, action: PayloadAction<string>) {
      state.deliveryLocationLabel = action.payload;
      localStorage.setItem('rms_location_label', action.payload);
    },
    setCartItemCount(state, action: PayloadAction<number>) {
      state.itemCount = action.payload;
    },
  },
});

export const { setSelectedBranch, setDeliveryLocation, setCartItemCount } = cartSlice.actions;
export default cartSlice.reducer;
