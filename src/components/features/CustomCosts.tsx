import React, { type ChangeEvent } from 'react';
import { useQuote } from '../../store/QuoteContext';
import type { CustomCostRow } from '../../types/contracts';

export function CustomCosts() {
    const { state, dispatch } = useQuote();
    const { customCosts } = state;

    const addCost = (): void => {
        const nextCost: CustomCostRow = {
            description: '',
            price: 0,
            qty: 1,
            discountPct: 0
        };
        dispatch({ type: 'SET_CUSTOM_COSTS', payload: [...customCosts, nextCost] });
    };

    const updateCost = (index: number, updates: Partial<CustomCostRow>): void => {
        const nextCosts = customCosts.map((cost, rowIndex) => (
            rowIndex === index ? { ...cost, ...updates } : cost
        ));
        dispatch({ type: 'SET_CUSTOM_COSTS', payload: nextCosts });
    };

    const removeCost = (index: number): void => {
        dispatch({
            type: 'SET_CUSTOM_COSTS',
            payload: customCosts.filter((_, rowIndex) => rowIndex !== index)
        });
    };

    return (
        <div className="bg-panel-bg border border-panel-border rounded-lg p-4 sm:p-6 mt-8">
            <div className="flex flex-wrap gap-3 justify-between items-center mb-4">
                <h3 className="text-lg font-semibold m-0 flex items-center gap-2">
                    Övriga kostnader
                </h3>
                <button
                    type="button"
                    onClick={addCost}
                    className="bg-secondary/20 text-secondary border border-secondary/30 text-xs px-4 py-2 rounded-md font-bold hover:bg-secondary/30 transition-colors"
                >
                    + Lägg till post
                </button>
            </div>

            <div className="space-y-4">
                {customCosts.length === 0 ? (
                    <p className="text-text-secondary text-sm">Inga övriga kostnader tillagda.</p>
                ) : (
                    customCosts.map((cost, index) => (
                        <div key={index} className="grid grid-cols-2 items-end gap-3 border-t border-border pt-4 animate-slide-in md:grid-cols-[minmax(0,1fr)_150px_100px_auto] [&_input]:min-w-0">
                            <div className="col-span-2 flex flex-col gap-1.5 md:col-span-1">
                                <label htmlFor={`cost-name-${index}`} className="text-xs font-bold text-text-secondary uppercase">Beskrivning</label>
                                <input
                                    id={`cost-name-${index}`}
                                    type="text"
                                    value={cost.description}
                                    onChange={(event: ChangeEvent<HTMLInputElement>) => updateCost(index, { description: event.target.value })}
                                    placeholder="T.ex. frakt, montering..."
                                    className="bg-input-bg border border-panel-border text-text-primary p-2 rounded-md text-sm outline-none focus:border-secondary"
                                />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <label htmlFor={`cost-price-${index}`} className="text-xs font-bold text-text-secondary uppercase">Pris (SEK)</label>
                                <input
                                    id={`cost-price-${index}`}
                                    type="number"
                                    value={cost.price}
                                    onChange={(event: ChangeEvent<HTMLInputElement>) => updateCost(index, { price: Number.parseFloat(event.target.value) || 0 })}
                                    className="bg-input-bg border border-panel-border text-text-primary p-2 rounded-md text-sm outline-none focus:border-secondary text-right"
                                />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <label htmlFor={`cost-qty-${index}`} className="text-xs font-bold text-text-secondary uppercase">Antal</label>
                                <input
                                    id={`cost-qty-${index}`}
                                    type="number"
                                    min="1"
                                    value={cost.qty}
                                    onChange={(event: ChangeEvent<HTMLInputElement>) => updateCost(index, { qty: Number.parseInt(event.target.value, 10) || 1 })}
                                    className="bg-input-bg border border-panel-border text-text-primary p-2 rounded-md text-sm outline-none focus:border-secondary text-center"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => removeCost(index)}
                                className="col-span-2 min-h-10 self-end justify-self-end rounded-md border border-danger-border bg-danger-bg px-3 py-2 text-sm font-semibold text-danger-text transition-colors md:col-span-1"
                                aria-label={`Ta bort kostnad ${index + 1}`}
                            >
                                Ta bort
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
