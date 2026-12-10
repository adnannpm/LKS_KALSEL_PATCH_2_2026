<?php

namespace Tests\Feature;

use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TransferTest extends TestCase
{
    use RefreshDatabase;

    public function test_transfer_writes_and_deletes_both_entries_together(): void
    {
        $this->seed();
        $owner = User::factory()->create();
        $source = Wallet::create(['user_id' => $owner->id, 'name' => 'Cash', 'currency_code' => 'IDR']);
        $target = Wallet::create(['user_id' => $owner->id, 'name' => 'Savings', 'currency_code' => 'IDR']);
        Sanctum::actingAs($owner);

        $entryId = $this->postJson('/api/transactions', [
            'wallet_id' => $source->id,
            'target_wallet_id' => $target->id,
            'amount' => 10000,
            'date' => '2026-07-01',
        ])->assertCreated()->json('data.id');

        $this->assertDatabaseCount('transactions', 2);
        $this->getJson("/api/wallets/{$source->id}")->assertJsonPath('data.balance', -10000);
        $this->getJson("/api/wallets/{$target->id}")->assertJsonPath('data.balance', 10000);

        $counterpart = Transaction::where('wallet_id', $target->id)->sole();
        $this->deleteJson("/api/transactions/{$counterpart->id}")->assertOk();

        $this->assertDatabaseMissing('transactions', ['id' => $entryId]);
        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_transfer_to_another_users_wallet_creates_no_entries(): void
    {
        $this->seed();
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $source = Wallet::create(['user_id' => $owner->id, 'name' => 'Cash', 'currency_code' => 'IDR']);
        $target = Wallet::create(['user_id' => $other->id, 'name' => 'Private', 'currency_code' => 'IDR']);
        Sanctum::actingAs($owner);

        $this->postJson('/api/transactions', [
            'wallet_id' => $source->id,
            'target_wallet_id' => $target->id,
            'amount' => 10000,
            'date' => '2026-07-01',
        ])->assertForbidden();

        $this->assertDatabaseCount('transactions', 0);
    }
}
