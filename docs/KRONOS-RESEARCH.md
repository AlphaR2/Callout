# Kronos for Callout: research report

Written 3 December 2026. Research only: nothing in the app's code was changed and nothing was committed. The only things written are this file and scratch files outside the repo.

**What this answers:** whether and how to build Kronos ([repo](https://github.com/shiyu-coder/Kronos), [paper arXiv 2508.02739](https://arxiv.org/abs/2508.02739)) into a solid engine behind (1) Zuby, the in-app AI, and (2) the forecasts drawn on charts and used in media, **without selling it as an alpha engine**.

## How to read the evidence labels

| Tag      | Meaning                                                                                                                                        |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **[S]**  | Read directly in a primary source (paper, code, Hugging Face file, official docs). The source is named.                                        |
| **[3P]** | A number someone else measured and published. I read it but did not re-run it.                                                                 |
| **[X]**  | Measured by me on this Mac during this task (Apple M3 Pro, 11 cores, 18 GB), using the released weights and the repo code at commit `67b630e`. |
| **[E]**  | My own estimate or reasoning. Treat as a hypothesis to test.                                                                                   |

What I could not read is listed in Appendix B. Appendix A checks the prior report (`Kronos Extension Report.html`) claim by claim.

---

## 0. The short version

1. **Kronos is a good sampler of plausible candle paths and a weak predictor of where price goes.** Independent post-cutoff tests on stocks, ETFs and index futures find no reliable directional edge and point forecasts worse than "no change" [3P]. The one place with modest, repeatable skill is **volatility / range**, and even there it only matches a GARCH or EWMA model [3P]. For crypto, the only public numbers are weak: hit rates of 50 to 53% on 1-minute BTC/ETH fine-tunes [3P], and one unverified report of a hourly-crypto deployment where stated confidence was 0.93 against a 0.478 realised hit rate [3P, unverified].
2. **The released predictor throws the distribution away.** `predict()` averages the `sample_count` paths inside the model code and returns only the mean (`np.mean(preds, axis=1)`, `model/kronos.py` line 467) [S]. A cone, a probability of up, or an expected range needs a small patch to keep the individual paths. Upstream pull requests for this are open and unmerged [S].
3. **The raw sample spread is not a calibrated uncertainty.** Two independent tests show it: sampled paths agree on direction much more often than outcomes do, and forecasts are about 1.5x as dispersed as realised moves (index futures, [arXiv 2611.12141](https://arxiv.org/abs/2611.12141)) [3P]; and raw sample dispersion scores far worse than path-implied volatility on QLIKE (1.042 against 0.378, ETFs) [3P]. **So every number shown to a user has to pass through a recalibration step and a scoreboard against dull baselines.** That is the product.
4. **The released code has known defects you must handle on day one:** the predictor never calls `.eval()`, so with the pinned `huggingface_hub==0.33.1` dropout is on and the second token ignores the first ([issue #415](https://github.com/shiyu-coder/Kronos/issues/415)); the second-stage cross-attention gets no rotary positions at inference ([#423](https://github.com/shiyu-coder/Kronos/issues/423)); there is no KV cache, so every generated step re-reads the whole context [S]. I reproduced the no-cache cost in section 6 [X].
5. **Latency is fine for a cached, scheduled service and bad for on-demand.** On this Mac's CPU, Kronos-small with 64 paths and a 24-step horizon takes tens of seconds; mini takes about 9 seconds (section 6) [X]. Cache by `(symbol, timeframe, last-bar time)` and compute on bar close.
6. **Data is not the blocker.** Callout already stores 1-minute bars (7 days), hourly bars "for good", and backfills volume from Phoenix, then Hyperliquid [S, repo `feeds/README.md`]. CoinGecko's OHLC endpoint has **no volume** and its 4-hour/daily candle choices are limited; the free Analyst plan from the hackathon is stated by the brief to end **31 December 2026**; I could not verify its terms (section 7) [unverified].
7. **Recommendation:** build a **calibrated forecast-cone and range service** whose job is to be right about _how uncertain_ things are. Ship Kronos paths only where they beat an EWMA/HAR cone on pinball loss and coverage under pass lines fixed in advance (section 12). Do not show a probability of up unless it passes its own reliability test; expect it to fail at hourly-to-daily horizons.

---

## 1. How Kronos works (question a)

All code references are to `model/kronos.py` and `model/module.py` on `master` (HEAD `67b630e`, last merged 13 April 2026) unless stated [S].

### 1.1 Two models in a pipeline

| Stage         | What it is                                                                                         | Config source                                 |
| ------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **Tokenizer** | A small transformer autoencoder that turns each 6-number candle into one 20-bit code               | `KronosTokenizer`, Hugging Face `config.json` |
| **Predictor** | A decoder-only transformer that predicts the next candle's code, coarse half first, then fine half | `Kronos`                                      |

### 1.2 The tokenizer

| Item                           | Value                                                                                                                                                | Source                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Input per candle               | 6 numbers: open, high, low, close, volume, amount (`d_in = 6`)                                                                                       | `config.json`                              |
| Embedding                      | `nn.Linear(6, 256)`                                                                                                                                  | `kronos.py` line 56                        |
| Encoder                        | `n_enc_layers - 1` = **3** transformer blocks, d_model 256, 4 heads, ff 512                                                                          | `kronos.py` lines 60-63, config (4 layers) |
| **Attention in the tokenizer** | **Causal, RoPE** (`is_causal=True`, `module.py` line 349). So a bar's code depends on the bars before it _in the same window_, not on the bar alone. | `module.py`                                |
| Quantiser                      | Binary Spherical Quantization (BSQ): project to 20 dims, L2-normalise, take the sign of each dim, giving 20 bits                                     | `BSQuantizer`, `module.py` lines 225-254   |
| Bits                           | `s1_bits = 10` (coarse), `s2_bits = 10` (fine): 1,024 x 1,024 codes (about 1.05 million)                                                             | `config.json`                              |
| Decoder                        | 3 blocks, then `Linear(256, 6)`. Can decode from the coarse 10 bits alone (`post_quant_embed_pre`) or all 20                                         | `kronos.py` lines 69-113                   |
| Tokenizer size                 | About 15.8 MB of weights each (`Kronos-Tokenizer-base`, `-2k`)                                                                                       | [X] file sizes                             |
| Tokenizer variants             | `Kronos-Tokenizer-base` (entropy group_size 4 in config; paper says 5) for small and base; `Kronos-Tokenizer-2k` (group_size 5) for mini             | HF configs                                 |

**Tokenizer loss.** The paper's objective is `L = L_coarse + L_fine + lambda * L_bsq` with lambda = 1 [S, paper section 3]. In code (fine-tune script `finetune/train_tokenizer.py` lines 141-144): `recon_pre = MSE(coarse-only reconstruction, input)`, `recon_all = MSE(full reconstruction, input)`, `loss = (recon_pre + recon_all + bsq_loss) / 2`. The BSQ term is `beta * commit + zeta * (gamma0 * per-sample entropy - gamma * codebook entropy)` with beta 0.05, gamma0 1.0, gamma 1.1, zeta 0.05 (HF config; paper appendix C gives the same roles) [S]. The first 10 bits are forced to carry a coarse sketch; the last 10 bits carry the residual.

**Codebook use.** The paper reports 97.66% of coarse codes and 85.25% of fine codes in use, and states that the full 20-bit vocabulary is 2^20 = 1,048,576 [S, appendix H, Table 11].

### 1.3 The predictor

| Item                          | Value (Kronos-small / base / mini)                                                                                                                                                                                               | Source                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Layers / d_model / heads / ff | 8 / 512 / 8 / 1,024 · 12 / 832 / 16 / 2,048 · 4 / 256 / 4 / 512                                                                                                                                                                  | HF `config.json` [S]; paper Table 1 for small and base    |
| Parameters                    | 24.7M · 102.3M · 4.1M                                                                                                                                                                                                            | README [S]                                                |
| Weights on disk (fp32)        | 99.0 MB · 409.3 MB · 16.4 MB                                                                                                                                                                                                     | [X] downloaded sizes                                      |
| Context                       | 512 · 512 · **2,048**                                                                                                                                                                                                            | README [S]                                                |
| Token embedding               | Two embeddings (1,024 entries each) for the coarse and fine halves, each scaled by sqrt(d_model), concatenated, then a `Linear(2d, d)` fusion (`HierarchicalEmbedding`)                                                          | `module.py` lines 400-443                                 |
| **Time features**             | Five integers per bar: minute (0-59), hour (0-23), weekday (0-6), day-of-month (1-31), month (1-12). Each has its own learnable embedding; the five are **summed** and added to the token embedding (`TemporalEmbedding`)        | `kronos.py` `calc_time_stamps`; `module.py` lines 536-562 |
| Block                         | Pre-norm RMSNorm, causal self-attention with RoPE, SwiGLU feed-forward                                                                                                                                                           | `module.py`                                               |
| Heads                         | Coarse head: `Linear(d, 1024)` over the final hidden state. Fine head: a **dependency-aware cross-attention layer** where the query is the embedding of the coarse token and keys/values are the context, then `Linear(d, 1024)` | `DualHead`, `DependencyAwareLayer`                        |
| **Predictor loss**            | Cross-entropy on the coarse token plus cross-entropy on the fine token, averaged: `(ce_s1 + ce_s2) / 2`                                                                                                                          | `DualHead.compute_loss`                                   |
| Training of the fine token    | Uses the model's **own sampled coarse token**, not teacher forcing (`use_teacher_forcing=False` by default); the authors say this reduces exposure bias                                                                          | `kronos.py` lines 267-272; paper section 3                |
| Dropout (pre-training)        | Small: FFN/residual 0.25, attention/token 0.1. Base: 0.2 / 0.0. Large: 0.0                                                                                                                                                       | paper Table 5 [S]                                         |
| Optimiser                     | AdamW, cosine schedule with 15,000-step linear warm-up from 10% of peak; peak LR 1e-3 (small), 5e-4 (base), 2e-4 (large)                                                                                                         | paper Table 5 and appendix C [S]                          |

The ablation (paper Table 2) found discrete cross-entropy beat continuous alternatives: price IC 0.0431 against 0.0212 (direct regression) and 0.0179 (probabilistic Student-t mixture) [S]. Those ICs are tiny in absolute terms; see section 3.

### 1.4 Normalisation, clipping, context handling

Done inside `KronosPredictor.predict` (`kronos.py` lines 544-547) [S]:

1. For each of the six columns separately: `mean` and `std` over **every row passed in**; `x = (x - mean) / (std + 1e-5)`; then `np.clip(x, -5, 5)`.
2. Time features come from the timestamps **as given** (no timezone handling).
3. Prices are z-scored as **levels**, not returns. A forecast is therefore in units of "window price standard deviations" and is mapped back by `* (std + 1e-5) + mean`.
4. **If you pass more than `max_context` bars, statistics are computed over all of them but only the last `max_context` tokens are used.** [S, `auto_regressive_inference` lines 408-414]. Pass at most `max_context` bars so the statistics match the context. [E]
5. During generation the context is a rolling buffer of the last `max_context` tokens (`torch.roll`), so a horizon that runs past the context drops the oldest bars.

**Consequence to know about [E]:** clipping and level normalisation put a ceiling on what the decoder can emit (roughly +/-5 window standard deviations of price level), so extreme tails are structurally under-represented. A user-reported symptom: on daily bars forecasts were pulled back toward the window mean, about 10 times as far as the normalisation mean was shifted ([issue #422](https://github.com/shiyu-coder/Kronos/issues/422), 29 Oct 2026, open) [3P]. Another issue asks whether the released weights were trained with a normalisation window that included the forecast bars; the fine-tune code was fixed on 11 April 2026 (commit `79d6d40`) but the authors have not said whether the weights predate the fix ([#307](https://github.com/shiyu-coder/Kronos/issues/307), [#228](https://github.com/shiyu-coder/Kronos/issues/228); open) [S]. **This is unresolved, so treat any in-window mean-reversion in the forecast as suspect until your own scoreboard shows otherwise.**

### 1.5 Sampling

`auto_regressive_inference` (`kronos.py` lines 389-469) [S]:

| Step | What happens                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Clip input, repeat it `sample_count` times along the batch (the paths run as a batch)                                                                         |
| 2    | `tokenizer.encode(x, half=True)` gives (coarse, fine) token ids for the history                                                                               |
| 3    | For each of `pred_len` steps: run the **full** context (no KV cache) through `decode_s1`, take logits at the last position                                    |
| 4    | Divide logits by temperature `T`, apply top-k (default 0, off) or **top-p** (nucleus), softmax, `multinomial` sample the coarse token                         |
| 5    | `decode_s2(context, sampled coarse token)` gives fine-token logits; sample again with the same `T` / `top_p`                                                  |
| 6    | Append both tokens to the buffer                                                                                                                              |
| 7    | **After all steps**, `tokenizer.decode` turns the complete token sequence back into 6-number candles once. Decoded candles are never fed back into the model. |
| 8    | `preds = np.mean(preds, axis=1)` **averages the sample paths** and returns one path                                                                           |

Defaults and the authors' settings:

| Setting         | `predict()` default | Paper (Table 6)                                                                                                 |
| --------------- | ------------------- | --------------------------------------------------------------------------------------------------------------- |
| Temperature `T` | 1.0                 | 0.6 for price and return forecasting; **0.9 for realised-volatility forecasting**; 1.0 for synthetic generation |
| `top_p`         | 0.9                 | 0.90 (0.95 for generation)                                                                                      |
| `top_k`         | 0 (off)             | not used                                                                                                        |
| `sample_count`  | 1                   | **10** for price, return and the investment simulation; 1 for volatility and generation                         |

The paper's own sensitivity study found that price and return forecasting prefer lower temperatures, while volatility forecasting and synthetic generation do best nearer 1.0 [S, appendix E]. **So the settings that give the best _point_ forecast (T 0.6, top_p 0.9) are the settings that narrow the distribution; for a cone you want T near 1.0 and top_p 1.0, then recalibrate.** An independent live-deployment note says the same about `top_p < 1` narrowing every path ([issue #395](https://github.com/shiyu-coder/Kronos/issues/395)) [3P].

The paper states that averaging more sampled paths improves IC and RankIC (Figure 7, N up to its plotted range) [S]. That is a statement about the _mean_; it says nothing about whether the _spread_ is honest.

---

## 2. The input contract and every hard-coded limit (question b)

### 2.1 `KronosPredictor` contract (`kronos.py` lines 482-661) [S]

| Argument                              | Requirement                                                                                                                                                                                                                                                |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `df`                                  | `pandas.DataFrame`. Must have `open, high, low, close`. `volume` and `amount` optional. **No NaN allowed** in the six columns (raises `ValueError`). Extra columns are ignored: the code selects `['open','high','low','close','volume','amount']` by name |
| `x_timestamp`                         | `pandas.Series` of datetimes, one per row of `df`. Used only for the five time integers. Same length as `df`                                                                                                                                               |
| `y_timestamp`                         | Series of future timestamps, **length must equal `pred_len`** (enforced in `predict_batch`; `predict` slices)                                                                                                                                              |
| `pred_len`                            | Steps ahead                                                                                                                                                                                                                                                |
| `T`, `top_k`, `top_p`, `sample_count` | See 1.5                                                                                                                                                                                                                                                    |
| `max_context`                         | Constructor argument: 512 for small and base, 2,048 for mini                                                                                                                                                                                               |
| `clip`                                | Constructor argument, default 5                                                                                                                                                                                                                            |
| Returns                               | `DataFrame` of `open, high, low, close, volume, amount`, indexed by `y_timestamp`, containing the **mean over `sample_count` paths**                                                                                                                       |

**Without volume/amount:** if `volume` is absent, both `volume` and `amount` are filled with **0.0** (lines 527-530). If `volume` is present but `amount` absent, `amount = volume * mean(open, high, low, close)` (line 532). The paper's crypto and forex tests gave the model OHLC only, with zeros for volume and amount [S, appendix D]. During pre-training volume and amount were zeroed for a random 5% of samples so the model copes when volume is missing [S, appendix B]. A column that is all zeros has standard deviation 0, so after `/(std + 1e-5)` it stays 0.

**`predict_batch`:** all series must have **identical length and identical `pred_len`** (lines 643-646); there is no padding support. The `key_padding_mask` argument exists in the model but is wired backwards (it is passed straight to PyTorch's `attn_mask`, whose meaning is the opposite), so padding does not work ([issue #427](https://github.com/shiyu-coder/Kronos/issues/427), open) [S].

### 2.2 What blocks extra features (order flow, funding, open interest, news)

| #   | Hard-coded limit                                                              | Where                                     | Effect                                                                                        |
| --- | ----------------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1   | Tokenizer input is exactly 6 features (`d_in = 6`)                            | `config.json`, `nn.Linear(d_in, d_model)` | A 7th column has no weights. Changing it means retraining the tokenizer **and** the predictor |
| 2   | Predictor column list fixed: `price_cols`, `vol_col`, `amt_vol`               | `KronosPredictor.__init__` lines 489-492  | Extra DataFrame columns are silently ignored                                                  |
| 3   | 20-bit code, 10+10 split, 1,024-way heads                                     | `s1_bits = s2_bits = 10`                  | Codebook meaning is tied to the six inputs. A wider candle probably needs more bits [E]       |
| 4   | Exactly five time features, with embedding tables sized 60 / 24 / 7 / 32 / 13 | `TemporalEmbedding`                       | No slot for "minutes to funding", session, or event flags                                     |
| 5   | Context 512 (small, base) / 2,048 (mini); the mini needs its own tokenizer    | README Model Zoo                          | Tokens from `Tokenizer-base` and `-2k` are **not interchangeable**                            |
| 6   | Same-length batches only                                                      | `predict_batch`                           | Per-symbol history length differences need padding done by you (not supported by the model)   |
| 7   | Averaged output only                                                          | `auto_regressive_inference` line 467      | No quantiles or paths from the public API on `master`                                         |
| 8   | Single-instrument input                                                       | the whole design                          | Each forecast sees one symbol's own history. No cross-asset input                             |

Extension routes (frozen-model add-on, adapter, retrain) are covered in the prior report and I agree with its reading of the constraint; the point for Callout is that **extra features should not go into Kronos**. They belong in the calibration layer (section 8), where a small model can use funding, open interest and the like against the Kronos output. [E]

---

## 3. Training data, cutoff, and how the authors evaluated (question c)

### 3.1 Training data

| Item                 | What the paper says                                                                                                                                                                                                                       | Source                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Size                 | About **12.11 billion** candle records, **96,569** assets, **45** exchanges (Table 13 totals), "more than 30 countries"                                                                                                                   | paper appendix B, Table 13 [S] |
| Crypto share         | One source: **Binance**, "Crypto, Perpetual Swap", **997 assets, 1,237,002,843 observations (about 10.2% of the corpus, my division)**, start date **31 Jan 2021**, timeframes 1m, 5m, 15m, 30m, 1H, 1D, 1W. **No 4H listed for Binance** | Table 13 [S]                   |
| Re-weighting         | Equities dominate the raw corpus, so sampling weights for crypto, futures and forex were increased                                                                                                                                        | appendix C [S]                 |
| Frequencies          | "7 sampling frequencies" in the main text; appendix filter table runs 1-minute to weekly                                                                                                                                                  | paper [S]                      |
| Cleaning             | Series split at price gaps (previous close to next open) above a per-frequency threshold (0.10 at 1m up to 0.50 weekly); illiquid and flat stretches removed; missing prices split the series rather than being filled                    | Table 4, Algorithm 1 [S]       |
| Cutoff               | "Pre-training data extends up to June 2024"; **the test period for every task starts July 2024**                                                                                                                                          | appendix D [S]                 |
| Cutoff verifiability | Corpus is not public. A request to state the per-model cutoff ([issue #265](https://github.com/shiyu-coder/Kronos/issues/265), April 2026) is unanswered                                                                                  | [S]                            |
| Release              | arXiv v1 on 2 Aug 2025; Hugging Face weights last modified 9 Sep 2025; AAAI 2026 acceptance posted 10 Nov 2025                                                                                                                            | README, HF API [S]             |
| Hardware             | Three pods of 8 x RTX 4090D (24 GPUs), used "for model training and all subsequent evaluations"                                                                                                                                           | appendix D [S]                 |
| Not disclosed        | Data vendor, exact instrument list, batch size, training duration, whether pre-training normalisation used past-only windows                                                                                                              | [S] (absence)                  |

Two things matter for Callout. **Crypto at 1m/5m/15m/30m/1H/1D is in the training mix** (Binance, from 2021), so Callout's native timeframes are in-distribution except **4H**, which would be a resample [E]. And the corpus is **Binance** USDT markets; Phoenix and Hyperliquid perps are different venues with different microstructure [E].

### 3.2 How the authors evaluated

| Item                           | Detail                                                                                                                                                                                                     | Source              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Tasks                          | Price-series forecasting; return forecasting; realised-volatility forecasting; synthetic K-line generation; an investment simulation                                                                       | paper [S]           |
| Universe                       | Stocks on 9 exchanges (6 "in-distribution", 3 not: Indonesia, Malaysia, Taiwan); **all Binance spot pairs** for crypto; **1,000+ FX pairs**. **Crypto and FX with OHLC only (no volume/amount)**           | appendix D [S]      |
| Lookback and horizon (Table 8) | 5m: 480 → 96; 15m: 160 → 32; **1-hour: 80 → 12**; **4-hour: 90 → 18**; daily: 40 → 12                                                                                                                      | [S]                 |
| Metrics                        | IC and RankIC (price series: per sample across steps, averaged over O/H/L/C; returns: pooled across samples); MAE and R² for volatility                                                                    | appendix D [S]      |
| Baselines                      | 25 models in four groups: 8 non-pre-trained deep models (iTransformer, PatchTST, ...), 5 zero-shot foundation models (Time-MoE, Moirai, TimesFM, Moment, Chronos), ARCH and GARCH, and 3 generative models | paper [S]           |
| Sampling                       | T 0.6, top_p 0.9, N = 10 for price, return and investment; T 0.9, N = 1 for volatility                                                                                                                     | Table 6 [S]         |
| Costs                          | Only in the investment simulation: **0.15% per trade**, daily CSI 300 / CSI 800, long-only top-k/drop-n with a 5-day minimum hold                                                                          | appendix D [S]      |
| Not reported                   | Any Sharpe ratio; any deflation for the number of configurations tried; any walk-forward re-estimation; any calibration of the sampled distribution                                                        | paper (absence) [S] |

### 3.3 The authors' numbers that matter here

Kronos small / base / large, from Tables 10, 14, 16, 18 of the PDF [S]:

| Result                                                   | Small  | Base   | Large      | Best comparison in same table                       |
| -------------------------------------------------------- | ------ | ------ | ---------- | --------------------------------------------------- |
| **Crypto**, price-series IC                              | 0.0247 | 0.0209 | 0.0211     | best deep baseline 0.0192                           |
| **Crypto**, price-series RankIC                          | 0.0138 | 0.0135 | 0.0129     | best baseline 0.0192 (Moment)                       |
| **Crypto**, return IC                                    | 0.0373 | 0.0376 | 0.0368     | best baseline 0.0446 (FEDformer, in the same table) |
| **Crypto**, return RankIC                                | 0.0332 | 0.0336 | 0.0333     | 0.0283                                              |
| **Crypto**, volatility MAE                               | 0.0147 | 0.0148 | 0.0145     | GARCH 0.0292, ARCH 0.0286                           |
| **Crypto**, volatility R²                                | 0.177  | 0.218  | 0.266      | ARCH 0.164, GARCH 0.158                             |
| Average over all assets, volatility R²                   | 0.249  | 0.247  | 0.262      | ARCH 0.228, GARCH 0.232                             |
| Average over all assets, volatility MAE                  | 0.0384 | 0.0372 | 0.0370     | GARCH 0.0405                                        |
| Investment simulation, CSI 300, annualised excess return | 18.05% | 19.11% | **21.93%** | best baseline 16.55% (Moment-large)                 |
| Investment simulation, CSI 800, annualised excess return | 17.72% | 18.67% | 19.74%     | best baseline 17.07%                                |

How to read this honestly:

- **The ICs are tiny.** An IC of 0.02 to 0.07 means the forecast explains roughly 0.04% to 0.5% of outcome variance (IC squared) [E]. The crypto price-series rank IC for Kronos-small (0.0138) is _below_ the best baseline in that table.
- **The headline trading result is from Kronos-large**, which is not released [S, README]. The released base model's CSI 300 excess return is 19.11% on an A-share long-only strategy with 0.15% costs; that says little about crypto perps.
- **Volatility is the strongest claim:** about 8.6% lower MAE than GARCH on average (0.0370 against 0.0405; the abstract rounds to 9%), and R² 0.18 to 0.27 on crypto against 0.16 for GARCH [S]. But the volatility test derives realised vol from a **single sampled path** (N = 1, T = 0.9) and scores it against realised vol from the same horizon, and GARCH is the only econometric competitor (no HAR, no EWMA) [S]. Independent tests that _do_ include HAR and EWMA are in section 4.
- **No limitations section.** I searched the full paper text. The authors state the 512-token context cap was chosen for resource reasons, state that whether candles contain enough short-term information is "beyond the scope" (appendix H, Q1), and note crypto/FX ran without volume [S]. The README's fine-tuning section says its example is a demo that is "not a production-ready quantitative trading system" and that its comments were written by an AI and may be inaccurate [S].

---

## 4. Independent evaluations (question d)

Release-date facts used below: pre-training data ends **June 2024**; paper on arXiv **2 Aug 2025**. One reviewer argues only data after the release date is safe, because between cutoff and release the authors could have chosen which checkpoint to publish after seeing the 2024-25 test period ([Pik](https://jiripik.com/2026/08/31/kronos-foundation-model-validation/)) [3P, argument]. I mark each test period against both dates.

### 4.1 The three sources you named

| Source                                                                                                                     | What it actually is                                                                                                                                                                                                                                                                                                                  | Setup                                                                  | Period vs cutoff (Jun 2024) / release (Aug 2025)                                                                     | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Jiri Pik, 31 Aug 2026](https://jiripik.com/2026/08/31/kronos-foundation-model-validation/)                                | An opinion and method post with a runnable protocol. **It contains no new measurements**: its numbers are quoted from GitHub issues #354, #355, #375 and the paper; its "Sharpe 1.5 → deflated 0.71" example is labelled a worked example, not a backtest                                                                            | n/a                                                                    | n/a                                                                                                                  | Proposes the "Release-Date Rule": test only on data created after release. Lists four defensible uses: a cross-sectional ranking feature, volatility, disciplined fine-tuning, and synthetic scenario generation                                                                                                                                                                                                                                                                                 |
| [Akiesel1/Honest-Forecast-Eval](https://github.com/Akiesel1/Honest-Forecast-Eval) (created 2 Jul 2026, pushed 21 Nov 2026) | A walk-forward harness with no-look-ahead tests and a "cheater forecaster" control. Evaluates Kronos-small on **~4 years of daily bars, 12 tickers** (indices, mega-cap tech, financials, energy, staples and a crypto ticker; the README does not name which), ~150 forecasts per ticker, lookback 256, horizon 5, `sample_count` 5 | Daily bars, about 2022 to 2026                                         | **Mostly before the cutoff**, so if memory helped it should have shown                                               | **0 of 12** beat the naive direction baseline; **0 of 12** beat a random walk on error; **0 of 12** had significant IC. **Median RMSE 2.14x a random walk**, replicated (2.138 then 2.144). Run 1 median IC +0.11, run 2 −0.04: same code, same tickers, sign flipped. A second preregistered study on 12 uncorrelated assets (including ETH-USD) is declared in `PREREG_FX.md`'s sibling plan, but I found no results file for it. The repo's FX studies (UIP, triangular) are not Kronos tests |
| [Say43/Finance-ETF-Forecasting](https://github.com/Say43/Finance-ETF-Forecasting) (created 8 Aug 2026)                     | Kronos-small **fine-tuned** on 22 US ETFs (VTI, XLF, VNQ held out), 360-day context, 20-day horizon, trained about 29 minutes on a Kaggle T4. Adds bias correction, shrinkage and **split-conformal intervals**, then walk-forward tests                                                                                             | Daily ETFs, 20 windows per symbol, calibration on earlier windows only | Training through 2025; test **partly overlaps the fine-tune data's era**, which the author flags as a leakage caveat | Direction: **no better than a random walk, slightly inverted at the tails** (59.0% hit rate against a 65.0% always-up rate; Pearson r −0.033 between signal and return). MAE: raw v2 4.2% _worse_ than naive on average, calibrated +0.96%. **Conformal bands were calibrated: the 80% band covered 78.4%, the 90% band 87.6%** (trained symbols). **Volatility: real but modest skill**, see 4.3                                                                                                |

### 4.2 Other independent evidence I found

| Source                                                                                                                                                                                                                    | Setup                                                                                                                                                                                                                                                                     | Period                                                                                                             | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Issue #354](https://github.com/shiyu-coder/Kronos/issues/354) (25 Jul 2026)                                                                                                                                              | Kronos-**mini**, AAPL daily, 100 forecast origins, lookbacks 250 and 280, horizons 2, 3, 5, three repeats, T 0.8, top_p 0.9, `sample_count` 3, 1,800 forecasts                                                                                                            | 26 Jul 2024 to 24 Jul 2026 (after cutoff; first year before release)                                               | Mean close MAPE **12% to 22% worse than a "repeat the last close" forecast** in all six configurations; beat persistence in 34% to 41% of runs; direction hit 48.5% to 54.3%                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| [Issue #355](https://github.com/shiyu-coder/Kronos/issues/355) (26 Jul 2026)                                                                                                                                              | Kronos-mini, 8 liquid US symbols, **30-minute** bars, lookback 100, horizon 24, frozen and fine-tuned, four unseen periods, plus a causal calibration layer and a cost-aware policy                                                                                       | Unseen periods (dates not given in the issue)                                                                      | Fine-tuning improved validation token loss but **not trading outcomes**; direction 45.0% to 60.4%; absolute error worse than last price in 3 of 4 periods; no stable net edge                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| [Issue #375](https://github.com/shiyu-coder/Kronos/issues/375) (29 Jul 2026)                                                                                                                                              | Kronos-small zero-shot, **cross-section of 182 US equities** (64 fallen or removed names kept to limit survivorship bias), lookback 40, horizon 12, T 0.6, top_p 0.9, N 10, 85 rebalances every 6 trading days, paper's settings                                          | 1 Jul 2024 to 7 Jul 2026                                                                                           | **IC +0.022, Newey-West t = 1.39** (95% CI −0.009 to +0.053), positive on 54% of dates and in all four sub-periods; a plain 5-day reversal signal scored +0.032 (t 1.97). Residual IC after factor regression +0.0134 (t 1.33). Long-short deciles: gross +15.6% a year (Sharpe 0.77, t 1.51), **net of 10 bp per side +7.2% (Sharpe 0.35, t 0.69)**; profit concentrated in a few names                                                                                                                                                                                                                                                                                                                                                                                               |
| [arXiv 2611.12141](https://arxiv.org/abs/2611.12141) (9 Nov 2026), preregistered                                                                                                                                          | E-mini Nasdaq-100 and S&P 500 futures, 1-minute bars; Kronos-small zero-shot with a 400-bar context and median of 20 paths, plus Kronos trained from scratch and fine-tuned; five other foundation models for comparison; baselines no-change, ridge, LightGBM, HAR, EWMA | Train 2018-2022; validation 2023-24; **blind 1 Jan 2025 to May 2026**; retrospective hold-out 3 Sep to 30 Oct 2026 | **0 of 160 model-representation-horizon cells beat no-change** (Hansen SPA p = 1.000). Kronos-small zero-shot error ratio vs no-change **1.72** (ES 1.69); from scratch 1.10; fine-tuned 1.99. Forecasts about **1.5x as dispersed as realised moves**; its sampled paths agree on direction much more often than outcomes do; filtering by agreement did not help. Errors before and after the cutoff were equal; shifting timestamps by a year changed forecasts by almost nothing (correlation 0.99 to 1.00), i.e. no sign of memorisation and little weight on the calendar embeddings. A daily rank signal replicated on the blind set (IC +0.116, p = 0.015) but trading it lost to buy-and-hold and **vanished in the hold-out**. (The audit's re-run did not re-infer Kronos.) |
| Zhong, Fu, Zhu, [_Foundation models do not beat simple volatility benchmarks: evidence from 5000 Chinese stocks_](https://www.sciencedirect.com/science/article/abs/pii/S1544612326011347), Finance Research Letters 2026 | About 5,000 A-shares, next-day volatility, zero-shot and fine-tuned Kronos, HAR-RV, MS-GARCH                                                                                                                                                                              | 2023 to 2025                                                                                                       | Per a search-result summary of the abstract (I could not open the page): zero-shot Kronos **last in every year, forecast error 2.4 to 2.6 times HAR-RV**; fine-tuning made it less accurate. **I did not read the full text.** [3P, summary only]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Say43 volatility race (same repo, [docs/results.md](https://github.com/Say43/Finance-ETF-Forecasting/blob/main/docs/results.md))                                                                                          | Realised vol of the next 20 days, SPY/QQQ/TLT, 90 non-overlapping points, fine-tuned Kronos                                                                                                                                                                               | Historical, with a leakage caveat                                                                                  | **Kronos path-volatility QLIKE 0.378, GARCH(1,1) 0.379, EWMA 0.380, persistence 0.453.** Correlation 0.382 against 0.285 (GARCH). **Raw sample dispersion** as the vol forecast: QLIKE **1.042**, far worse. The Kronos and GARCH errors correlate at 0.85, so they carry almost the same information                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

### 4.3 Crypto and hourly crypto (the case that matters for Callout)

I found **no careful, preregistered, post-release test of Kronos on hourly crypto perps**. What exists:

| Source                                                                                                   | Setup                                                                                                                                                                                                                                                                                                                               | Result                                                                                                                                                                                                                                               | Weight                                                                                    |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [`Shadowell/Kairos-base-crypto`](https://huggingface.co/Shadowell/Kairos-base-crypto) model card         | Kronos-base **fine-tuned** on BTC/USDT + ETH/USDT **1-minute** Binance spot bars, Jan 2024 to Apr 2026, lookback 256, predict 30 minutes, with an added exogenous channel (its 5 crypto-native features were fed as zeros) and a quantile head. Test: **1 Jan to 16 Apr 2026** (304,710 bars; after the paper's release)            | Direction hit rate: **fine-tuned 50.37% (1 min), 50.95% (5 min), 52.92% (30 min); original Kronos weights 50.78%, 51.61%, 52.49%.** Rank IC 0.011 to 0.076. Fine-tuning helped only at 30 minutes                                                    | [3P], author's own card, short horizon, spot                                              |
| [Issue #395](https://github.com/shiyu-coder/Kronos/issues/395) (26 Aug 2026, a pull-request description) | The author says they run Kronos-small live on **hourly crypto klines** and grade every forecast. P(up) derived from path agreement                                                                                                                                                                                                  | Average stated confidence **0.93 against a realised hit rate of 0.478** over 249 graded directional forecasts (Brier 0.45); the 184 forecasts claiming over 90% landed at 0.505. The author attributes part of it to `top_p < 1` narrowing the paths | [3P], **unverified, anonymous, no data shared**. Consistent with the futures result above |
| Paper's crypto rows                                                                                      | Binance spot, OHLC only, Table 8 horizons                                                                                                                                                                                                                                                                                           | See 3.3: IC about 0.02 to 0.04                                                                                                                                                                                                                       | [S]                                                                                       |
| Kronos [live demo](https://shiyu-coder.github.io/Kronos-demo/)                                           | Kronos-**mini**, BTC/USDT hourly, last 360 hours, **30 paths**, next 24 hours; shows "upside probability 66.7%" (that is 20 of 30 paths) and "volatility amplification 83.3%" (25 of 30). **The page's data stamp reads 4 Jul 2026**; the update job stopped ([issue #386](https://github.com/shiyu-coder/Kronos/issues/386), open) | Shows no scoring of past forecasts, so it is an illustration, not evidence                                                                                                                                                                           | [S]                                                                                       |

### 4.4 What the independent evidence adds up to

| Target                                     | Evidence                                                                                                                                                                                                                            | Verdict for a product                                                                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Direction** of the next bars or day      | No edge in every independent test (ETFs, stocks, index futures, daily and intraday). Hit rates 48% to 54%; one crypto 30-minute figure at 52.9%                                                                                     | **Do not present it.** If shown at all, show "no edge detected"                                                                              |
| **Point price path**                       | 1.7x to 2.1x the error of "no change" on futures and daily stocks; 12% to 22% worse MAPE on AAPL                                                                                                                                    | **Do not draw a single predicted line as if it were an expectation.** Draw a cone around the last price                                      |
| **Cross-section rank**                     | IC about +0.02, t 1.4                                                                                                                                                                                                               | A weak, possibly real feature. Not a headline                                                                                                |
| **Volatility / range**                     | Authors: R² 0.25 against GARCH 0.23; crypto 0.18 to 0.27 against 0.16. Independent: a statistical tie with GARCH/EWMA on ETFs; beats HAR but not EWMA on 5-minute futures vol; **worse than HAR (2.4x) on 5,000 A-shares next-day** | **The only target where Kronos has any case, and the case is "ties a cheap baseline".** Judge it against EWMA and HAR on your own scoreboard |
| **Spread of sampled paths as uncertainty** | Overdispersed 1.5x and overconfident on agreement (futures); dispersion QLIKE 1.04 (ETFs); recalibrated with conformal it covered 78% and 88% (ETFs)                                                                                | **Never show raw spread. Recalibrate, then verify coverage.**                                                                                |

---

## 5. Which targets are forecastable (question g, first half)

Ordered from most to least forecastable. The ranking is textbook and consistent with the evidence in section 4 [S/3P]; the verdict column is my judgement [E].

| Target                                                     | Why                                                                                                              | Best-known baselines                     | Kronos's case                                                                             |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Realised volatility / range** over the next 1h to 1d     | Volatility clusters and is strongly persistent (Corsi's HAR, RiskMetrics EWMA are hard to beat)                  | EWMA, HAR-RV, GARCH                      | Ties EWMA/GARCH on ETFs, beats GARCH in the paper, loses to HAR on A-shares (section 4.2) |
| **Width of the 80% cone** (the same thing, in price terms) | Follows from volatility                                                                                          | EWMA-t or filtered historical simulation | Same as above                                                                             |
| **Probability of touching a level** within N bars          | A function of volatility and drift; drift is negligible at hourly scale, so this is mostly a volatility question | Brownian first-passage with EWMA sigma   | Not tested by anyone; needs the calibrated cone                                           |
| **Direction** (P up)                                       | Near-zero signal at 1h to 1d; any "edge" is below transaction costs in every independent test                    | Base rate, no-change                     | None demonstrated                                                                         |
| **Point path**                                             | Same as direction, plus error compounding over 24 autoregressive steps                                           | No-change (last close)                   | Worse than no-change in every independent test                                            |

Rule for the product: **the headline output is the range, not the direction.**

---

## 6. Serving: latency, memory, throughput (question e)

### 6.1 What I measured (label [X])

Machine: **Apple M3 Pro, 11 cores, 18 GB**, torch 2.8.0, repo commit 67b630e, local weights loaded and `.eval()` applied. Input: **400 candles of context, 24 steps predicted**, T 0.6, top_p 0.9 (the Zuby shape: 24 hourly steps). One symbol per call. Best of the repeated runs. Scripts are in the session scratchpad (`bench/bench.py`); the numbers are one machine, a laptop under normal load, not a server.

| Model (params from HF configs: mini 4.1M, small 24.7M, base 102.3M [S]) | Device         | 10 paths | 30 paths | 64 paths                                                 | Peak RSS |
| ----------------------------------------------------------------------- | -------------- | -------- | -------- | -------------------------------------------------------- | -------- |
| **mini**                                                                | CPU, 5 threads | 1.25 s   | 4.0 s    | **8.5 s**                                                | 3.0 GB   |
| mini                                                                    | CPU, 2 threads | 1.65 s   | 5.3 s    | not run                                                  | 3.1 GB   |
| mini                                                                    | M3 GPU (MPS)   | 1.0 s    | 2.5 s    | failed, out of memory                                    | n/a      |
| **small**                                                               | CPU, 5 threads | 5.9 s    | 18.6 s   | **38.4 s**                                               | 4.0 GB   |
| small                                                                   | CPU, 2 threads | 7.6 s    | 22.4 s   | not run                                                  | 3.5 GB   |
| small                                                                   | M3 GPU (MPS)   | 4.0 s    | 12.1 s   | **out of memory** (MPS limit 22.6 GB, 6.2 GB model side) | n/a      |
| **base**                                                                | CPU, 5 threads | 20.2 s   | 58.0 s   | not run (extrapolates to about 125 s [E])                | 4.7 GB   |

What this says:

1. **Time grows almost linearly in paths**, because the repo recomputes attention over the whole window at every step with no KV cache (section 1) and `predict()` runs all paths as one batch [S, code].
2. **The 64-path memory wall is real**: the same code that fits 30 paths ran out of 22.6 GB on a 64-path small run. Memory scales with paths times context squared per layer [E]. On a server, cap paths per call or batch in chunks of 16 to 32.
3. **Mini is about 4.5 times faster than small and 16 times faster than base** on CPU (my division). Its 2048-token context is not needed for 24 hourly steps.
4. The Mac GPU helped little for small (4.0 s against 5.9 s at 10 paths); a CUDA card would be different, but I have not measured one.
5. **Numbers I did not measure** are marked below.

### 6.2 Numbers from other people (label [3P])

| Source                                                                                                                        | Claim                                                                                                      | Caveat                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| PR [#174](https://github.com/shiyu-coder/Kronos/pull/174) / [#192](https://github.com/shiyu-coder/Kronos/pull/192) (unmerged) | A KV-cache plus batching patch reported on the order of 3 to 10x speedups on an A100 for the sampling loop | Author's own benchmark; patch not in the default branch; I did not run it |
| Kronos README                                                                                                                 | Describes batch prediction and says GPU is recommended for it                                              | No latency figures given [S]                                              |
| Live demo page                                                                                                                | Runs mini, 30 paths, 24 steps from a static job rather than live per request                               | An update job, not a service [S]                                          |

### 6.3 Estimates (label [E])

| Setup                                             | Cost per forecast (mini, 24 steps, 400 ctx) | Basis                                                       |
| ------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------- |
| CPU server, 4 shared vCPU, 32 paths in two chunks | **about 5 to 8 s**                          | my M3 numbers at 2 threads, derated for a slower cloud core |
| Same, with the KV-cache patch applied             | **about 1 to 3 s**                          | the 3 to 10x range in PR #192; unverified on this model     |
| Consumer GPU (RTX 3060-4090 class), 64 paths      | **well under 1 s**                          | scaling of the A100 reports; not measured                   |

### 6.4 Is there enough compute for Callout's scale?

51 markets times 4 timeframes (1h, 4h, 1d plus a 15m view) is about 150 to 200 forecast keys. Hourly bar close means about 51 forecasts an hour for the 1h timeframe, and fewer for the others. At about 6 s each on CPU that is **about 5 minutes of single-core work per hour for all hourly forecasts** [E]. So **batch precompute at bar close works on a small CPU service**; per-click computation does not need to be real-time, which is what the cache key (below) is for. This is the main architectural conclusion: **precompute, do not compute on request.**

### 6.5 Service shape

| Piece         | Recommendation                                                                                                                                                                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language      | Python FastAPI service, separate from the Fastify server. The Node server calls it over private networking. Kronos is PyTorch-only; do not try ONNX in v1                                                                                                  |
| Model loading | Load once at startup, call `.eval()` (the repo's own defaults skip it, section 1), pin the code to commit 67b630e and the Hugging Face weight SHAs [S/E]                                                                                                   |
| Batching      | One worker, a queue; **batch several symbols into one `predict_batch` call** when they share lookback and horizon (the repo requires equal lengths [S])                                                                                                    |
| Caching       | Key `(model, symbol, timeframe, last_closed_bar_time, horizon)`. The forecast is immutable for that key, so cache in Postgres (permanent, it doubles as the scoring log, see section 12) with a short in-memory layer. Never forecast from an unclosed bar |
| Triggering    | A job at each bar close per timeframe, plus lazy compute on first request for a missed key. Serve the last completed forecast with its `as_of` while a new one computes                                                                                    |
| Railway       | Railway has no GPU in the plans I read [E, could not confirm]. Run **mini on CPU**, one service, 4 vCPU and 8 GB RAM as a starting size (RSS 3 to 5 GB measured above, plus headroom). The Python image is large (torch) at about 2 GB; build it once      |
| Memory budget | RSS 3.0 GB (mini), 4.0 GB (small), 4.7 GB (base), measured with 400 ctx and up to 64 paths on CPU                                                                                                                                                          |
| Failure       | If the service is down, Zuby falls back to the existing EWMA cone (section 12) and labels the output "statistical estimate"                                                                                                                                |

---

## 7. Candle data sources (question f)

Callout already has **Phoenix** as the primary feed and **Hyperliquid** as the fallback, with `market_candles` (1m, kept 7 days) and `market_hours` (kept for good) [S, repo: `apps/server/src/modules/feeds/`]. The first matters for Kronos because the training mix is **1m to weekly Binance perps**, and Kronos is most accurate on the cadence it saw.

| Source                                                                                                         | Endpoint                                                                   | Granularity                                                                                                                 | Depth                                                   | Limits                                                                                                                                                                  | Notes                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Phoenix** (existing)                                                                                         | REST `/v1/candles/{sym}?timeframe=1m\|1h&startTime&endTime&limit`          | 1m, 1h                                                                                                                      | 2,500 candles per range request                         | Per repo's `history.ts` / `backfill.ts` [S, repo]                                                                                                                       | Same venue the user trades on, so the forecast and the chart agree                                                                                                                |
| **Hyperliquid** (existing fallback)                                                                            | Info `candleSnapshot`                                                      | 1m up to 1M                                                                                                                 | The **most recent 5,000 candles** per request           | Documented as an IP weight limit; **I could not read the exact number**                                                                                                 | Perps only; the page lists the endpoint [S, read]                                                                                                                                 |
| **Binance public data**                                                                                        | `data.binance.vision` monthly and daily zipped klines, plus REST `/klines` | 1m to 1M                                                                                                                    | Years (the Kronos training source starts Jan 2021)      | REST `klines`: up to 1,000 rows per call and weight-based IP limits; **docs page could not be opened (the user declined access), so these figures are from memory** [E] | Free, deep; **different venue** from Callout's, useful for **fine-tuning and back-testing**, not for what the user sees                                                           |
| **CoinGecko** `/coins/{id}/ohlc`                                                                               | Coin ID, USD                                                               | Auto: 30 min (1-2 days), 4 h (3-30 days), 4 days (31+); paid plans can set `interval=hourly` (1/7/14/30/90 days) or `daily` | Basic plan: past 2 years; Analyst and above: full range | Demo 100 calls/min; paid plans vary; 4xx/5xx errors **also count** toward the rate limit                                                                                | Index price across venues, not a perp. Candles are **close-time stamped**; values can be revised for 2 days; refreshed every 15 minutes; **no volume in this endpoint** [S, read] |
| **CoinGecko onchain** (GeckoTerminal) `/onchain/networks/{net}/pools/{addr}/ohlcv/{day\|hour\|minute\|second}` | Aggregates 1/4/12 h; 1/5/15 min; 1/15/30 s                                 | 1,000 rows per call, up to 6 months per call, page back with `before_timestamp`                                             | Basic: 6 months; Analyst+: Sept 2021 onward             | Cache 10 s (paid) or 60 s (demo/keyless)                                                                                                                                | Includes **volume**. For tokens that only have DEX pools; gaps when no swaps unless `include_empty_intervals=true` [S, read]                                                      |

### 7.1 The Analyst plan from the Long Tail hackathon

Task brief says: **500,000 calls, 500 requests/min, free until 31 Dec 2026**, with attribution rules. **I could not verify any of that from a public page** (the plan terms are a prize benefit, not on the pricing page I read) [unverified]. Plain consequences if true:

- **Today is 3 Dec 2026, so it expires in about four weeks.** Do not design the Kronos pipeline on it. Treat it as a bridge for back-fills and a one-off back-test download.
- CoinGecko's terms generally require attribution and restrict redistribution; a free-plan or prize-plan key may not be licensed for a commercial product after the promotion. **Get the exact terms in writing before relying on it for production** [E].
- 500 req/min is ample for 51 symbols; the binding limit is **terms, not rate**.

### 7.2 Recommended data flow

1. **Live and chart candles: Phoenix**, falling back to Hyperliquid, as today. Closed bars only.
2. **Research and fine-tuning: Binance public data** (free, deep, no key), plus Hyperliquid 5,000-candle snapshots for venue-matched samples.
3. **CoinGecko: only for the Zuby context fields that need cross-venue index prices or non-perp tokens**, never as the primary candle source. Keep it behind a flag.
4. **Resampling**: build 4h and 1d from 1h/1m **closed** bars with a single shared function; **Kronos saw no 4h on Binance**, so check 4h forecasts separately in the scoreboard [E].
5. **Volume and amount**: Kronos takes six columns. Where a source has no volume (CoinGecko `/ohlc`), the repo substitutes zeros (section 2) and the forecast is out-of-distribution; **do not use no-volume series for Kronos** [S, code; E].

---

## 8. Honest outputs and calibration (question g, second half)

### 8.1 What to show

| Output                                                                   | How computed                                                                     | Calibrated how                                                                                                                                 |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cone**: 10th, 25th, 50th, 75th, 90th percentile **price** at each step | Per-step quantiles of the sampled close paths (64 paths, T about 1.0, top_p 1.0) | Scale the half-widths by a factor fitted on **past** forecasts so that realised coverage matches nominal (split-conformal or quantile scaling) |
| **Expected range**                                                       | The 10 to 90 band over the horizon, and its width as % of price                  | Same factor                                                                                                                                    |
| **P(close above last close) at horizon**                                 | Share of paths above the last close                                              | **Shown only if it passes the gate in 8.3**; otherwise suppressed and the UI says "no directional edge measured"                               |
| **Volatility label** (low, normal, high)                                 | The cone's width against that symbol's own trailing history                      | Percentile of past widths                                                                                                                      |

Do not show: the mean path as a line, a "target price", "confidence 93%" style labels, or a count of paths agreeing ("20 of 30 paths up"), which the live demo does and the evidence above says is overconfident [S/3P].

### 8.2 Calibration and scoring, step by step

| Step                                                  | Method                                                                                                                                                                                         |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Coverage**                                          | Fraction of outcomes inside the 80% band. Test: Kupiec unconditional coverage, Christoffersen independence (overlapping horizons are dependent, so use non-overlapping or HAC-corrected tests) |
| **Pinball (quantile) loss** at 10/25/50/75/90, summed | Lower is better; the proper score for quantile forecasts. CRPS is the integral of it                                                                                                           |
| **PIT histogram**                                     | Where the realised close falls in the forecast CDF; flat is calibrated, U shape is overconfident                                                                                               |
| **Reliability curve + Brier** for P(up)               | Bin forecasts, plot realised frequency; Brier skill against the base rate                                                                                                                      |
| **QLIKE** for variance forecasts                      | Against HAR and EWMA, with **Diebold-Mariano** on the loss differences (HAC)                                                                                                                   |
| **Recalibration**                                     | Fit the scale factor on a trailing window of past forecasts only (e.g. last 500 per timeframe); never on the evaluation set                                                                    |

### 8.3 Baselines every forecast must beat (computed by the same job, same as-of time)

| Baseline      | Definition                                                                               |
| ------------- | ---------------------------------------------------------------------------------------- |
| **No-change** | Median = last close; cone from the baseline's own sigma                                  |
| **EWMA**      | RiskMetrics lambda 0.94 on hourly log returns, Student-t quantiles. **Primary baseline** |
| **HAR**       | Realised variance regressed on daily/weekly/monthly averages, on rolling window          |
| **Empirical** | The symbol's own historical return distribution at that horizon                          |

**Pre-registered pass/fail lines** are in section 12.5. In short: if Kronos cannot beat EWMA-t on pinball loss with statistical significance after recalibration, **the product ships the EWMA cone and says so**.

### 8.4 Pitfalls the evidence points to

- **Raw sample spread is the wrong uncertainty** (QLIKE 1.04 against 0.38 for EWMA in the ETF test; overdispersed 1.5x in futures). Recalibrate or do not use.
- **`top_p` below 1 narrows the sample distribution** (issue #395 author's explanation); for a cone use `top_p = 1.0` and T about 1.0, then calibrate [3P, E].
- **Overlapping horizons inflate significance.** A 24-step forecast made every hour overlaps 23/24 with the next; count independent samples as one per 24 hours [E].
- **Survivorship and selection:** Callout lists 51 majors; results on majors may not carry to small caps [E].

---

## 9. Fine-tuning (question h)

| Question                  | Answer                                                                                                                                                                                                                                                                                                                                                                                                            | Label      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Does the repo support it? | Yes: `finetune/` has a two-stage recipe (tokenizer, then predictor), a Qlib-based A-share data pipeline, and a CSV-based variant. The README calls the example a demo, "not a production-ready quantitative trading system"                                                                                                                                                                                       | [S]        |
| Cost                      | Say43's ETF run: small, 22 ETFs, about **29 minutes on one Kaggle T4**. A crypto perp set (51 symbols, a few years of 1h) is the same order: **under a day on one rented GPU, tens of dollars**                                                                                                                                                                                                                   | [3P] + [E] |
| Does it help?             | Kairos (crypto, 1m, Binance spot): +0.5 to +1.5 points hit rate at 30 min vs original weights, none at 1 to 5 min. Issue #355: better token loss, no better trading. arXiv 2611.12141: **fine-tuned Kronos was worse (1.99 vs 1.72 error ratio)** than zero-shot. Zhong et al.: fine-tuning made volatility forecasts less accurate. Say43: ETF direction no better than a random walk; vol QLIKE tied with GARCH | [3P]       |
| Verdict                   | **Not worth doing before the zero-shot scoreboard exists.** Evidence that it improves calibrated range forecasts is nil, and the extra risk is real                                                                                                                                                                                                                                                               | [E]        |

Leakage and overfitting risks specific to this task [E]:

1. **Pre-training overlap**: the corpus includes Binance crypto from 2021 through June 2024, and the corpus is not public, so any "fine-tune and test" on 2021-24 crypto is contaminated. **Test only after 2 Aug 2025** (Pik's Release-Date Rule), and with a gap of at least one horizon between train and test.
2. **Overlapping windows**: train and validation windows made from the same series by sliding a 1-bar stride are near-duplicates; split by time, never by window.
3. **Tokenizer drift**: fine-tuning the tokenizer changes every downstream token; fine-tune the predictor only if at all.
4. **Selection**: with N configurations tried on one test period the best one is inflated; apply a deflated-Sharpe-style correction only if a trading claim is made, and for range forecasts pre-register one configuration.
5. **Normalisation leak**: the weights may have been trained with whole-window normalisation that includes the forecast horizon (section 1). A "truncation invariance" test (section 12.5) detects it.
6. **Regime**: the post-2025 crypto regime (ETF flows, perp-DEX growth) is what you will serve; a fine-tune on 2021-24 bakes in the old one.

If Daniel does revisit it later: fine-tune **mini or small on 1h Hyperliquid/Binance perps 2022 to mid-2025**, validate on a gap-separated 2025-H2 window, test on the live scoreboard only.

---

## 10. Licence (question i)

| Item                          | Status                                                                                                                                                                                                                                | Label        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Repo code                     | **MIT** licence file in the repo                                                                                                                                                                                                      | [S]          |
| Model weights on Hugging Face | Cards list **MIT** for Kronos-mini, -small, -base and both tokenizers                                                                                                                                                                 | [S] (HF API) |
| Kronos-large                  | Not released                                                                                                                                                                                                                          | [S]          |
| Commercial use                | MIT allows it. No attribution field beyond keeping the licence notice in a distribution. The paper asks citation in academic use                                                                                                      | [S]          |
| Training-data licence         | **Not stated.** The corpus is exchange data from 45 venues; its licence is unknown. MIT weights do not tell you whether the trained model carries any vendor restrictions. Low practical risk, nonzero, and not resolvable by reading | [E]          |
| CoinGecko                     | Its terms, not MIT, govern the data (attribution, no redistribution); see 7.1                                                                                                                                                         | [S/E]        |
| Not legal advice              | A lawyer should read the CoinGecko and exchange-data terms before launch                                                                                                                                                              |              |

---

## 11. Grounding Zuby (question j)

Zuby must never be asked "will BTC go up?" and left to improvise from the model's text. The service gives Zuby **structured JSON**; Zuby only narrates it.

### 11.1 What Zuby is given

```json
{
  "symbol": "SOL-PERP",
  "timeframe": "1h",
  "as_of": "2026-12-03T14:00:00Z",
  "last_close": 142.31,
  "engine": { "name": "kronos-mini", "code_sha": "67b630e", "weights_sha": "<hf-sha>", "calibration": "v3" },
  "cone": [{ "t": "2026-12-03T15:00:00Z", "p10": 140.9, "p25": 141.6, "p50": 142.2, "p75": 143.0, "p90": 143.8 }],
  "range_pct": { "p10_p90_width": 3.4, "vs_30d_median": 1.2 },
  "p_up": null,
  "scoreboard": { "coverage_80_last_500": 0.79, "beats_ewma": false, "n": 612, "window": "2026-11-04..2026-12-03" },
  "status": "ok | stale | fallback_ewma | withheld"
}
```

### 11.2 Rules in Zuby's prompt and in code

| Rule                                                                                                    | Why                                                            |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Quote only numbers in the JSON; if a number is not there, say it is not available                       | Stops invented levels                                          |
| Always state **as-of time** and **engine** ("statistical estimate, Kronos-mini, as of 14:00 UTC")       | Provenance                                                     |
| Describe as **a range of outcomes**, never a prediction; no "will", "expect", "target"                  | Honest framing; the evidence says there is no directional edge |
| If `p_up` is null, say "no directional estimate"                                                        | Gate in 8.1                                                    |
| If `status` is not `ok`, say so and use the fallback label                                              | Honest degradation                                             |
| Show `scoreboard.coverage_80_last_500` when asked "how reliable"; say plainly if `beats_ewma` is false  | Honest self-assessment                                         |
| No investment advice or "buy/sell"; link to a short disclaimer; this is entertainment/education context | Safety (the product is a game; Zuby is not an advisor)         |
| Code-level guard: a post-check strips any price in Zuby's answer that is not in the JSON                | Enforces the first rule rather than hoping                     |

The existing Zuby stand-in (`forecast.ts`, KSTEPS 24, seeded statistical model, graded in `zuby_grades`) has a similar shape; **the new endpoint should return that shape plus the extra fields** so the UI and grading keep working [S, repo].

---

## 12. Recommended production build

### 12.1 Smallest sound first version (about 5 days) [E]

| Day | Work                                                                                                                                                                                                                                                                                                                           | Done when                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| 1   | Python FastAPI service with pinned Kronos (code 67b630e, mini weights SHA), `.eval()`, **a small vendored patch so the individual sampled paths are returned instead of only their mean (section 0, point 2)**, `/health`, one `POST /forecast`. Docker image. Phoenix/Hyperliquid candle loader reusing existing history code | A forecast for one symbol returns in under 10 s on a 4 vCPU box                    |
| 2   | **EWMA-t and no-change baselines** in the same service; Postgres table `forecasts` (key, as-of, model, params, seed, quantiles JSON); bar-close scheduler                                                                                                                                                                      | Every bar close writes Kronos and baseline rows for all symbols, 1h only           |
| 3   | **Scoring job**: as outcomes arrive, write pinball loss, coverage hits, PIT per row; simple scoreboard query                                                                                                                                                                                                                   | A page or SQL view shows coverage and pinball versus EWMA per symbol               |
| 4   | Recalibration factor (rolling, past only) applied at read time; Fastify route returning the Zuby-compatible shape plus new fields; Zuby prompt and guard                                                                                                                                                                       | Zuby answers with a cone, as-of and engine label; fallback to EWMA if service down |
| 5   | Truncation-invariance leak test, load test, runbook, **ship in shadow mode** (logging only; UI still shows the old stand-in)                                                                                                                                                                                                   | Shadow data accumulating; pass/fail dashboard live                                 |

Go live in the UI only **after 4 to 6 weeks of shadow data pass the lines in 12.5**. Day 5 therefore ends with a safe, honest system, not a launched feature.

### 12.2 What to add next (in order of value)

1. 4h and 1d timeframes, with their own scoreboard lines (4h is out of the training set).
2. KV-cache patch (vendored, with a test proving identical outputs to upstream on fixed seeds) if latency or CPU cost bites.
3. P(up) display, only if it passes its gate.
4. Add HAR as a second baseline; use the better of EWMA and HAR as the "fallback cone".
5. Optional: small/base ensemble vs mini, judged by the scoreboard, not by size.
6. Fine-tuning (section 9), last, and only against the live scoreboard.

### 12.3 Service contract

| Endpoint                                     | Request                                     | Response                                                                       |
| -------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------ |
| `GET /health`                                | none                                        | `{"ok":true,"engine":{...},"loaded":true}`                                     |
| `POST /forecast`                             | `{"symbol","timeframe","horizon","as_of?"}` | The JSON in 11.1, with `cone[]`, `range_pct`, `p_up`, `status`                 |
| `GET /forecast/{symbol}/{timeframe}`         | none                                        | Latest cached for the last closed bar; 202 plus `status:"computing"` if absent |
| `GET /scoreboard?symbol=&timeframe=&window=` | none                                        | Coverage, pinball ratio vs EWMA, DM statistic, n, as JSON                      |
| `POST /admin/recalibrate`                    | none (internal only)                        | New factor and the window it used                                              |

Fastify calls these server-side only; the client never calls the Python service. Zuby reads the Fastify route.

### 12.4 Data pipeline

1. **Ingest** closed candles from Phoenix (Hyperliquid fallback) into `market_candles`/`market_hours` (existing).
2. **At bar close** (+5 s), build the 400-candle context window (6 fields, volume and amount from the feed; if a venue lacks amount, document how it is set), ending at the last closed bar; resample 4h/1d from closed 1h bars.
3. **Forecast** 24 steps, 64 paths (2 chunks of 32), T 1.0, top_p 1.0, fixed seed logged.
4. **Store** raw quantiles and baseline quantiles with the code SHA and calibration version.
5. **Score** each row when its horizon closes; recompute the rolling calibration factor and the scoreboard.

### 12.5 Evaluation harness: pass/fail lines fixed in advance

All thresholds are my proposals [E]. **Commit them before the shadow period starts** and do not change them after seeing results.

| #   | Test                                                                                                                                                      | Pass line                                                             | If it fails                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------ |
| 1   | **Coverage**: pooled realised coverage of the calibrated 80% band, non-overlapping forecasts                                                              | Within ±5 points of 80%, over ≥500 independent forecasts, ≥20 symbols | Withhold the cone from the UI; fall back to EWMA |
| 2   | **Pinball loss** vs EWMA-t, same quantiles                                                                                                                | Kronos ≤ 0.98 × EWMA, Diebold-Mariano p < 0.05 (HAC)                  | Ship EWMA cone; Kronos stays in shadow           |
| 3   | **Volatility** (QLIKE) vs HAR                                                                                                                             | Ratio ≤ 0.98, DM t ≤ −2                                               | Do not claim a volatility edge                   |
| 4   | **P(up)** shown only if: Brier skill vs base rate has a bootstrap 95% CI above 0 and the reliability slope is 0.8 to 1.2                                  | Both conditions                                                       | Suppress P(up) (the expected result)             |
| 5   | **Leak test**: truncation invariance (forecast from a window cut at t must equal the forecast from a longer window that is cut at t before normalisation) | Identical within float tolerance                                      | Block release; investigate normalisation         |
| 6   | **Reproducibility**: same inputs and seed give the same quantiles                                                                                         | Identical                                                             | Block release                                    |
| 7   | **Logging completeness**: every forecast written before its outcome exists                                                                                | 100%                                                                  | Block release                                    |
| 8   | **Latency**: p95 time to first cached forecast after bar close                                                                                            | < 60 s                                                                | Reduce paths or apply KV-cache patch             |

What gets logged per forecast: symbol, timeframe, last-bar time, as-of time, code SHA, weights SHA, calibration version, seed, T, top_p, paths, quantiles at every step, baseline quantiles, later the realised closes. Evaluate only on forecasts logged **after** the release date of the evaluation protocol, never retro-fitted.

### 12.6 Risks

| Risk                                               | Mitigation                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Kronos does not beat EWMA                          | Ship EWMA cone; keep Kronos in shadow; product honesty unaffected                          |
| Users read the cone as advice                      | UI wording, "range not a prediction", disclaimer; Zuby rules in 11                         |
| Upstream code defects (section 1)                  | Pin the commit; call `.eval()`; do not patch the model without scoring the patched version |
| Venue mismatch (Binance training, Phoenix serving) | Scoreboard on Callout's own venue only                                                     |
| CPU cost / latency spikes                          | Precompute, cache; KV-cache patch                                                          |
| Memory (64 paths)                                  | Chunk to 32                                                                                |
| CoinGecko terms                                    | Keep it out of the critical path                                                           |
| Model staleness                                    | Pinned weights; re-evaluate on the live scoreboard each quarter                            |
| Marketing claim risk                               | Do not say "AI predicts" or "alpha"; say "range estimate, tested publicly"                 |

### 12.7 Open questions for Daniel

1. Is the 24-hour horizon (24 hourly steps) the right product horizon, or do users want 15 minutes and 4 hours?
2. Is a 4 to 6 week shadow period acceptable before anything changes in the UI?
3. Can the Phoenix candle feed provide volume and turnover ("amount")? If not, what do we substitute?
4. Is CoinGecko's Analyst plan licensed for production after 31 Dec 2026, and is any of its data needed at all?
5. Who owns the scoreboard page: public, or internal only at first?

---

## Appendix A. Check of the earlier report ("Kronos Extension Report", compiled 28 Nov 2026)

Verdicts: **Confirmed** = I checked it against the paper, code or HF configs. **Unconfirmed** = I did not or could not check it. **Wrong/misleading** = contradicted or missing something that matters.

| Claim in the earlier report                                                                       | Verdict                                      | Evidence                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Six input fields: open, high, low, close, volume, amount; nothing else                            | **Confirmed**                                | `KronosPredictor` hard-codes the four price columns plus `volume` and `amount` (kronos.py lines 489 to 491); extra DataFrame columns are not read                                                                                                                                                                   |
| Tokenizer `d_in = 6`, mapped to 256 dimensions                                                    | **Confirmed**                                | Tokenizer configs: `d_in: 6`, `d_model: 256`                                                                                                                                                                                                                                                                        |
| 20-bit token: 10-bit coarse plus 10-bit fine                                                      | **Confirmed**                                | Configs and code (section 1)                                                                                                                                                                                                                                                                                        |
| Each field z-scored over the lookback window and clipped to ±5                                    | **Confirmed**                                | Predictor code (section 1)                                                                                                                                                                                                                                                                                          |
| Context: mini 2,048; small and base 512; large unreleased                                         | **Confirmed**                                | HF configs, README                                                                                                                                                                                                                                                                                                  |
| Params 4.1M / 24.7M / 102.3M / 499.2M                                                             | **Confirmed**                                | README and HF cards                                                                                                                                                                                                                                                                                                 |
| Volume and amount zeroed for 5% of training samples                                               | **Confirmed**                                | Paper, "randomly set to zero for 5% of the input samples"                                                                                                                                                                                                                                                           |
| AdamW with a cosine schedule                                                                      | **Confirmed**                                | Paper                                                                                                                                                                                                                                                                                                               |
| 12 billion candles, about 45 exchanges, data to June 2024, tests from July 2024                   | **Confirmed**                                | Paper appendix B and D                                                                                                                                                                                                                                                                                              |
| 24 consumer GPUs (3 × 8 RTX 4090D)                                                                | **Confirmed**                                | Paper appendix D                                                                                                                                                                                                                                                                                                    |
| Crypto and FX evaluations used OHLC only                                                          | **Confirmed**                                | Paper appendix D                                                                                                                                                                                                                                                                                                    |
| Headline CSI 300 21.9% result came from Kronos-large, which is unreleased                         | **Confirmed**                                | Table 18 of the PDF; README lists large as not released                                                                                                                                                                                                                                                             |
| Demo: mini, BTC/USDT hourly, 360 hours, 30 paths, 24 steps                                        | **Confirmed**, with an addition              | Matches the demo page; **the demo's stamped data date is 4 Jul 2026 and its update job has stopped** ([issue #386](https://github.com/shiyu-coder/Kronos/issues/386)), which the earlier report does not say                                                                                                        |
| "Extra columns are ignored" by the wrapper                                                        | **Confirmed**                                | Code                                                                                                                                                                                                                                                                                                                |
| Independent tests after the cutoff found little directional edge                                  | **Confirmed**, and understated               | Section 4: every independent test I found shows no usable edge; futures show 1.7x worse error than no-change                                                                                                                                                                                                        |
| Route A (frozen Kronos as a feature in a small second model) is the right first step              | **Partly agree**                             | Sound in structure, but section 4 shows the Kronos forecast carries almost no directional information, so a second model is mostly a model of the extra features; that is a different project from "honest range forecasts"                                                                                         |
| Order-flow edge fades within about 30 s (Shabashev, Nov 2026)                                     | **Unconfirmed**                              | Not in my task; I did not open that paper                                                                                                                                                                                                                                                                           |
| Gamma studies (Finance Research Letters 2026; Lachowicz SSRN 2025; open BTC gamma reconstruction) | **Unconfirmed**                              | Not in my task; not read                                                                                                                                                                                                                                                                                            |
| Binance public liquidation files stop after March 2024                                            | **Unconfirmed**                              | Not checked                                                                                                                                                                                                                                                                                                         |
| Data and GPU prices (Aperiodic, Tardis, ThetaData, Vast.ai, RunPod)                               | **Unconfirmed**                              | Not checked; prices change fast and the report itself calls them estimates                                                                                                                                                                                                                                          |
| Compute table (GPU hours for routes A to C)                                                       | **Arithmetic checks, assumptions are loose** | I recomputed the 6 × params × candles × passes × 5 allowance at 3e13 FLOP/s and got the same hours (mini about 9 h, small about 57 h, base about 233 h). The real cost is uncertain by a large factor; it is an order-of-magnitude figure                                                                           |
| Short answer says Route A compute "under $100"; the cost table says "under $10"                   | **Internal inconsistency** (minor)           | The two figures describe different scopes, but should be one number                                                                                                                                                                                                                                                 |
| Describes the released code as working as published                                               | **Misleading by omission**                   | It does not mention the defects found in the code: no `.eval()` in the predictor (dropout stays on), the s2 rotary issue, an inverted padding mask, and the cache-less decoding cost (section 1). It also does not mention the missing 4h in the training data or that raw path spread is overconfident (section 4) |

The earlier report is a fair teardown of **what the model is**. It is silent on **whether its output is calibrated**, which is the question for Callout.

---

## Appendix B. What I could not read or verify

| Item                                                                                               | Why                                                                           | Effect                                                                   |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Binance REST and `klines` docs page                                                                | The user declined access to the page in the built-in browser; I did not retry | Binance limits in section 7 are from memory and flagged                  |
| The 2026 Finance Research Letters paper on Chinese stocks                                          | Paywalled; only a search-result summary was visible                           | Quoted as a summary, flagged [3P, summary only]                          |
| Hyperliquid exact rate-limit numbers                                                               | The page text I read did not show them in a form I could cite                 | Flagged; the 5,000-candle figure comes from the repo's own `backfill.ts` |
| CoinGecko Analyst plan from the hackathon (500k calls, 500/min, to 31 Dec 2026, attribution rules) | Not on any public page I could find                                           | Reported as the task brief's claim, unverified                           |
| Pre-training corpus and per-model cutoff                                                           | Not public; issue #265 unanswered                                             | Cutoff is the paper's statement only                                     |
| Kairos model card training data and the #395 author's data                                         | Self-reported, no data shared                                                 | Weight as anecdote                                                       |
| Large-model performance, CUDA/GPU latency                                                          | Large is unreleased; I have no CUDA GPU here                                  | GPU numbers are other people's or estimates                              |
| Base model at 64 paths on CPU                                                                      | Skipped for time; extrapolated                                                | Marked [E]                                                               |
| 2-thread runs at 64 paths                                                                          | Not run                                                                       | Not reported                                                             |
| arXiv 2611.12141 (index futures): did the re-run re-infer Kronos?                                  | The paper says its audit re-run did not                                       | Read as stated                                                           |
| Railway plans/GPU                                                                                  | Not read directly                                                             | Flagged [E]                                                              |
| Whether Callout's Phoenix candles include volume and turnover                                      | Not checked in code at the field level                                        | Open question 3 in section 12.7                                          |
| The Honest-Forecast-Eval ticker list and crypto ticker                                             | README does not name them                                                     | Reported as "12 tickers"                                                 |

Not changed: no repository source file, and no commit. The only file added to the repo is this report.

---

## Appendix C. Sources

**Primary**

- Kronos repository (MIT), commit 67b630e: [github.com/shiyu-coder/Kronos](https://github.com/shiyu-coder/Kronos); files `model/kronos.py`, `model/module.py`, `finetune/`, `README.md`, `LICENSE`.
- Kronos paper: [arXiv 2508.02739](https://arxiv.org/abs/2508.02739) (v1, 2 Aug 2025; AAAI 2026).
- Hugging Face model cards and configs: `NeoQuasar/Kronos-mini`, `-small`, `-base`, `Kronos-Tokenizer-2k`, `-base` (weights loaded and benchmarked locally).
- Live demo: [shiyu-coder.github.io/Kronos-demo](https://shiyu-coder.github.io/Kronos-demo/).
- GitHub issues and PRs: #174, #192, #265, #354, #355, #375, #386, #393, #395 (via the GitHub issues API).

**Independent evaluations**

- Jiri Pik, [Kronos foundation model validation](https://jiripik.com/2026/08/31/kronos-foundation-model-validation/) (31 Aug 2026).
- [Akiesel1/Honest-Forecast-Eval](https://github.com/Akiesel1/Honest-Forecast-Eval).
- [Say43/Finance-ETF-Forecasting](https://github.com/Say43/Finance-ETF-Forecasting), including `docs/results.md`.
- [arXiv 2611.12141](https://arxiv.org/abs/2611.12141), preregistered index-futures audit.
- Zhong, Fu, Zhu, _Foundation models do not beat simple volatility benchmarks_, Finance Research Letters 2026 (summary only).
- [Shadowell/Kairos-base-crypto](https://huggingface.co/Shadowell/Kairos-base-crypto) model card.

**Data providers**

- CoinGecko docs: [Coin OHLC Chart by ID](https://docs.coingecko.com/reference/coins-id-ohlc), [Pool OHLCV Chart by Pool Address](https://docs.coingecko.com/reference/pool-ohlcv-contract-address), [Errors and Rate Limits](https://docs.coingecko.com/docs/errors-and-rate-limits).
- Hyperliquid docs: [Info endpoint](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint).
- Binance public data: [github.com/binance/binance-public-data](https://github.com/binance/binance-public-data) README.
- Callout repository files (read only): `apps/server/src/modules/feeds/{README.md,history.ts,backfill.ts}`, `apps/server/src/modules/zuby/{README.md,forecast.ts}`.

**Earlier report**: `/Users/mac/Downloads/Kronos Extension Report.html` (28 Nov 2026).

**Measured by me**: Apple M3 Pro, 11 cores, 18 GB, torch 2.8.0, benchmark script at `bench/bench.py` in the session scratchpad.
