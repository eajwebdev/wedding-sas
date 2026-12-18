<?php

namespace Tests\Feature;

use App\Models\Message;
use App\Models\User;
use App\Models\Wedding;
use App\Support\WeddingContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ChatTest extends TestCase
{
    use RefreshDatabase;

    private function couple(string $first, string $email): User
    {
        $user = User::create(['name' => "{$first} & Maria", 'email' => $email, 'password' => 'password123']);
        $user->wedding()->create(['slug' => Wedding::freeSlug($first, 'Maria'), 'content' => WeddingContent::forCouple($first, 'Maria', null)]);

        return $user->fresh();
    }

    private function owner(): User
    {
        $owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'password123']);
        $owner->forceFill(['is_owner' => true])->save();

        return $owner;
    }

    public function test_a_couple_and_the_owner_can_chat(): void
    {
        $chela = $this->couple('Chela', 'chela@example.com');
        $owner = $this->owner();

        $this->actingAs($chela)->getJson('/api/my/messages')->assertOk()->assertJson(['messages' => [], 'more' => false]);
        $this->postJson('/api/my/messages', ['body' => "  Hi!\r\nHow do I pay?  "])->assertCreated()->assertJsonPath('message.body', "Hi!\nHow do I pay?")->assertJsonPath('message.mine', true);
        $first = Message::first()->id;

        // The owner sees the conversation with an unread count, opens it, and answers
        $this->actingAs($owner)->getJson('/api/messages/unread')->assertExactJson(['unread' => 1]);
        $this->getJson('/api/owner/chats')->assertOk()->assertJsonPath('chats.0.names', 'Chela & Maria')->assertJsonPath('chats.0.unread', 1)->assertJsonPath('chats.0.last', "Hi!\nHow do I pay?");
        $this->getJson("/api/owner/chats/{$chela->wedding->id}")->assertOk()->assertJsonPath('messages.0.mine', false)->assertJsonPath('email', 'chela@example.com');
        $this->getJson('/api/messages/unread')->assertExactJson(['unread' => 0]); // opening it marks it read
        $this->postJson("/api/owner/chats/{$chela->wedding->id}", ['body' => 'Scan the Maya QR under Payment.'])->assertCreated()->assertJsonPath('message.mine', true);

        // The couple gets only what is new, sees the answer as not theirs, and sees their own message was read
        $this->actingAs($chela)->getJson('/api/messages/unread')->assertOk()->assertJsonPath('unread', 1);
        $new = $this->getJson("/api/my/messages?after={$first}")->assertOk()->json();
        $this->assertCount(1, $new['messages']);
        $this->assertSame('Scan the Maya QR under Payment.', $new['messages'][0]['body']);
        $this->assertFalse($new['messages'][0]['mine']);
        $this->assertSame($first, $new['seenUpTo']);
        $this->getJson('/api/messages/unread')->assertJsonPath('unread', 0);
    }

    public function test_the_couple_hears_within_seconds_when_the_owner_marks_them_paid(): void
    {
        $chela = $this->couple('Chela', 'chela@example.com');
        $owner = $this->owner();

        $before = $this->actingAs($chela)->getJson('/api/messages/unread')->assertOk()->json('status');
        $this->assertSame($before, $this->getJson('/api/messages/unread')->json('status')); // nothing changed, nothing reloads

        $this->actingAs($owner)->postJson("/api/owner/weddings/{$chela->wedding->id}/paid")->assertSuccessful();
        $after = $this->actingAs($chela->fresh())->getJson('/api/messages/unread')->json('status');
        $this->assertNotSame($before, $after);
        $this->getJson('/api/my/wedding')->assertJsonPath('paid', true);
    }

    public function test_couples_never_see_each_others_messages(): void
    {
        $chela = $this->couple('Chela', 'chela@example.com');
        $ana = $this->couple('Ana', 'ana@example.com');
        $owner = $this->owner();
        $this->actingAs($chela)->postJson('/api/my/messages', ['body' => 'Private to Chela'])->assertCreated();
        $this->actingAs($owner)->postJson("/api/owner/chats/{$chela->wedding->id}", ['body' => 'Reply to Chela'])->assertCreated();

        $this->actingAs($ana)->getJson('/api/my/messages')->assertOk()->assertJson(['messages' => []]);
        $this->getJson('/api/messages/unread')->assertJsonPath('unread', 0);
        // A wedding id in the request changes nothing, and the owner pages are closed to couples
        $this->postJson('/api/my/messages', ['body' => 'From Ana', 'wedding_id' => $chela->wedding->id])->assertCreated();
        $this->assertSame(1, $chela->wedding->messages()->where('from_owner', false)->count());
        $this->getJson('/api/owner/chats')->assertForbidden();
        $this->getJson("/api/owner/chats/{$chela->wedding->id}")->assertForbidden();
        $this->postJson("/api/owner/chats/{$chela->wedding->id}", ['body' => 'pretending to be the owner'])->assertForbidden();
        $this->assertSame(['Private to Chela'], collect($this->actingAs($chela)->getJson('/api/my/messages')->json('messages'))->where('mine', true)->pluck('body')->all());
    }

    public function test_messages_are_checked_and_deleted_with_the_invitation(): void
    {
        $chela = $this->couple('Chela', 'chela@example.com');
        $this->actingAs($chela)->postJson('/api/my/messages', ['body' => "   \n "])->assertStatus(422)->assertJsonPath('message', 'Type a message first.');
        $this->postJson('/api/my/messages', ['body' => str_repeat('a', 2001)])->assertStatus(422);
        $this->postJson('/api/my/messages', ['body' => '<script>alert(1)</script>'])->assertCreated()->assertJsonPath('message.body', '<script>alert(1)</script>'); // stored as text; React shows it as text
        $this->actingAs($this->owner())->postJson('/api/my/messages', ['body' => 'hi'])->assertStatus(422); // the owner uses the inbox

        $this->postJson('/api/logout');
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/my/messages')->assertUnauthorized();

        $chela->delete();
        $this->assertSame(0, Message::count());
    }

    public function test_pages_send_the_standard_security_headers(): void
    {
        foreach (['/login', '/api/session'] as $url) {
            $this->get($url)->assertHeader('X-Frame-Options', 'SAMEORIGIN')->assertHeader('X-Content-Type-Options', 'nosniff')
                ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')->assertHeader('Content-Security-Policy', "frame-ancestors 'self'");
        }
    }

    public function test_a_message_sent_again_after_a_lost_connection_is_saved_once(): void
    {
        $chela = $this->couple('Chela', 'chela@example.com');
        $ana = $this->couple('Ana', 'ana@example.com');
        $id = 'c0ffee00-1111-4222-8333-444455556666';
        $first = $this->actingAs($chela)->postJson('/api/my/messages', ['body' => 'Salamat po! 💍🎉', 'clientId' => $id])->assertCreated()->json('message');
        $again = $this->postJson('/api/my/messages', ['body' => 'Salamat po! 💍🎉', 'clientId' => $id])->assertOk()->json('message');
        $this->assertSame($first['id'], $again['id']);
        $this->assertSame($id, $again['clientId']);
        $this->assertSame(1, Message::count());
        $this->assertSame('Salamat po! 💍🎉', Message::first()->body); // emoji survive

        // The same id from another couple is their own message, and a bad id is refused
        $this->actingAs($ana)->postJson('/api/my/messages', ['body' => 'Hello', 'clientId' => $id])->assertCreated();
        $this->assertSame(1, $chela->wedding->messages()->count());
        $this->postJson('/api/my/messages', ['body' => 'x', 'clientId' => 'bad id!'])->assertStatus(422);
        // Very long words and many lines are kept as typed (blank runs shortened)
        $long = str_repeat('a', 300)."\n\n\n\n\nEnd";
        $this->postJson('/api/my/messages', ['body' => $long])->assertCreated()->assertJsonPath('message.body', str_repeat('a', 300)."\n\nEnd");
    }

    public function test_new_messages_come_in_order_and_older_ones_page_back(): void
    {
        $chela = $this->couple('Chela', 'chela@example.com');
        $owner = $this->owner();
        foreach (range(1, 130) as $n) {
            $chela->wedding->messages()->create(['from_owner' => $n % 2 === 0, 'body' => "m{$n}"]);
        }
        $latest = $this->actingAs($chela)->getJson('/api/my/messages')->assertOk()->json();
        $this->assertCount(100, $latest['messages']);
        $this->assertTrue($latest['more']);
        $this->assertSame('m31', $latest['messages'][0]['body']);
        $this->assertSame('m130', end($latest['messages'])['body']);
        $older = $this->getJson('/api/my/messages?before='.$latest['messages'][0]['id'])->json();
        $this->assertSame(['m1', 'm30'], [$older['messages'][0]['body'], end($older['messages'])['body']]);
        $this->assertFalse($older['more']);
        // Reading marks the owner's messages read; the owner's unread counts only the couple's
        $this->assertSame(0, $chela->wedding->messages()->where('from_owner', true)->whereNull('read_at')->count());
        $this->actingAs($owner)->getJson('/api/messages/unread')->assertExactJson(['unread' => 65]);
    }
}
